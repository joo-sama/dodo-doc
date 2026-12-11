-- Dodo Doc online: accounts, synced progress, friends groups and a server-scored daily leaderboard.
-- Row-level security is on for every table. Players can only read and write their own progress.
-- Daily scores are written only by the `daily` edge function (service role), never by browsers.

-- Profiles -------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'Player'), '@', 1)), 30));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Synced progress --------------------------------------------------------------
create table public.user_games (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  record jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.user_games enable row level security;
create policy "own games" on public.user_games for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create table public.user_kv (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (key in ('dailySets', 'notebook', 'customQuestions', 'srs', 'meta', 'settings')),
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.user_kv enable row level security;
create policy "own kv" on public.user_kv for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Canonical daily sets (same questions for everyone) -------------------------
create table public.daily_sets (
  date date primary key,
  qids text[] not null,
  created_at timestamptz not null default now()
);
alter table public.daily_sets enable row level security;
create policy "daily sets are public" on public.daily_sets for select to anon, authenticated using (true);

-- Server-scored daily results -------------------------------------------------
create table public.daily_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  score int not null check (score between 0 and 700),
  correct int not null check (correct between 0 and 7),
  bird text,
  rare boolean not null default false,
  detail jsonb not null default '[]',
  submitted_at timestamptz not null default now(),
  primary key (user_id, date)
);
alter table public.daily_scores enable row level security;
create policy "read own scores" on public.daily_scores for select to authenticated
  using ((select auth.uid()) = user_id);

-- Friends groups ---------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  invite_code text not null unique,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.groups enable row level security;

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index group_members_user_idx on public.group_members (user_id);
alter table public.group_members enable row level security;

-- Membership check that does not recurse through RLS.
create or replace function public.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = gid and m.user_id = (select auth.uid()));
$$;

create policy "members see their groups" on public.groups for select to authenticated
  using (public.is_group_member(id));
create policy "members see group members" on public.group_members for select to authenticated
  using (public.is_group_member(group_id));
create policy "leave a group" on public.group_members for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Profiles are visible to yourself and to people who share a group with you.
create policy "see self and group mates" on public.profiles for select to authenticated
  using (
    id = (select auth.uid()) or exists (
      select 1 from public.group_members a join public.group_members b on a.group_id = b.group_id
      where a.user_id = (select auth.uid()) and b.user_id = profiles.id
    )
  );
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Group actions (RPC) ------------------------------------------------------------
create or replace function public.create_group(group_name text)
returns public.groups language plpgsql security definer set search_path = '' as $$
declare
  g public.groups;
  code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  if (select count(*) from public.groups where owner_id = (select auth.uid())) >= 10 then
    raise exception 'You can own at most 10 groups';
  end if;
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.groups where invite_code = code);
  end loop;
  insert into public.groups (name, invite_code, owner_id)
  values (left(trim(group_name), 40), code, (select auth.uid())) returning * into g;
  insert into public.group_members (group_id, user_id) values (g.id, (select auth.uid()));
  return g;
end $$;

create or replace function public.join_group(code text)
returns public.groups language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  select * into g from public.groups where invite_code = upper(trim(code));
  if g.id is null then raise exception 'No group has that invite code'; end if;
  if (select count(*) from public.group_members where group_id = g.id) >= 50 then
    raise exception 'This group is full (50 players)';
  end if;
  insert into public.group_members (group_id, user_id) values (g.id, (select auth.uid()))
  on conflict do nothing;
  return g;
end $$;

-- Consecutive days with a verified score, ending on `day` (or the day before, if `day` is not played yet).
create or replace function public.verified_streak(uid uuid, day date)
returns int language sql stable security definer set search_path = '' as $$
  with recursive run(d) as (
    select x.date from public.daily_scores x
    where x.user_id = uid and x.date = (
      case when exists (select 1 from public.daily_scores y where y.user_id = uid and y.date = day) then day else day - 1 end)
    union all
    select run.d - 1 from run
    where exists (select 1 from public.daily_scores x where x.user_id = uid and x.date = run.d - 1)
  )
  select count(*)::int from run;
$$;
revoke execute on function public.verified_streak(uuid, date) from anon, authenticated, public;

-- Leaderboard for one group and day: score that day, 7-day total and verified streak.
create or replace function public.group_board(gid uuid, day date)
returns table (user_id uuid, display_name text, score int, correct int, bird text, rare boolean, week_total int, streak int, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_group_member(gid) then raise exception 'Not a member of this group'; end if;
  return query
  select m.user_id, p.display_name, s.score, s.correct, s.bird, coalesce(s.rare, false),
    coalesce((select sum(w.score) from public.daily_scores w where w.user_id = m.user_id and w.date between day - 6 and day), 0)::int,
    public.verified_streak(m.user_id, day),
    m.user_id = (select auth.uid())
  from public.group_members m
  join public.profiles p on p.id = m.user_id
  left join public.daily_scores s on s.user_id = m.user_id and s.date = day
  where m.group_id = gid
  order by s.score desc nulls last, p.display_name;
end $$;

-- Delete my account: removes the auth user; every table cascades.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Log in first'; end if;
  delete from public.groups where owner_id = (select auth.uid())
    and not exists (select 1 from public.group_members m where m.group_id = groups.id and m.user_id <> (select auth.uid()));
  -- Groups that still have other members are handed to the longest-standing member.
  update public.groups g set owner_id = (
    select m.user_id from public.group_members m where m.group_id = g.id and m.user_id <> (select auth.uid()) order by m.joined_at limit 1
  ) where g.owner_id = (select auth.uid());
  delete from auth.users where id = (select auth.uid());
end $$;

revoke execute on function public.create_group(text), public.join_group(text), public.group_board(uuid, date), public.delete_my_account() from anon, public;
grant execute on function public.create_group(text), public.join_group(text), public.group_board(uuid, date), public.delete_my_account() to authenticated;
revoke execute on function public.handle_new_user() from anon, authenticated, public;

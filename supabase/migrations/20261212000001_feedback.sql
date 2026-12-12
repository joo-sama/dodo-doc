-- General feedback from the in-app "Send feedback" form. Anyone can send;
-- only the project owner reads it (Table editor -> feedback, or reports.feedback).
create table public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('idea', 'problem', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  reply_to text check (char_length(reply_to) <= 200),
  page text check (char_length(page) <= 60),
  status text not null default 'new' check (status in ('new', 'read', 'done'))
);

alter table public.feedback enable row level security;

create policy "anyone can send feedback" on public.feedback
  for insert to anon, authenticated
  with check ((user_id is null or user_id = auth.uid()) and status = 'new');

revoke all on public.feedback from anon, authenticated;
grant insert (kind, message, reply_to, page) on public.feedback to anon, authenticated;

create or replace view reports.feedback as
  select created_at, kind, message, reply_to, page, status, (user_id is not null) as has_account
  from public.feedback order by created_at desc;
revoke all on reports.feedback from public, anon, authenticated;

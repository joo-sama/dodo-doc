-- Players (logged in or not) can flag a question. Only the project owner reads
-- flags, in the Supabase dashboard (Table editor -> question_flags).
create table public.question_flags (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  qid text not null check (char_length(qid) between 1 and 40),
  reason text not null check (char_length(reason) between 1 and 60),
  note text check (char_length(note) <= 1000),
  attempt text check (char_length(attempt) <= 300),
  status text not null default 'open' check (status in ('open', 'fixed', 'dismissed'))
);

alter table public.question_flags enable row level security;

create policy "anyone can send a flag" on public.question_flags
  for insert to anon, authenticated
  with check ((user_id is null or user_id = auth.uid()) and status = 'open');

revoke all on public.question_flags from anon, authenticated;
grant insert (qid, reason, note, attempt) on public.question_flags to anon, authenticated;

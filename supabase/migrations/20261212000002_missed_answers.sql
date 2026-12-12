-- Answers players typed that weren't on the sheet ("not on our sheet").
-- Anonymous on purpose: no user id, only the question and the words typed.
-- Used to find missing answers; read via reports.missed_answers.
create table public.missed_answers (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  qid text not null check (char_length(qid) between 1 and 40),
  answer text not null check (char_length(answer) between 1 and 80)
);
create index missed_answers_qid on public.missed_answers (qid);

alter table public.missed_answers enable row level security;
create policy "anyone can report a missed answer" on public.missed_answers
  for insert to anon, authenticated with check (true);
revoke all on public.missed_answers from anon, authenticated;
grant insert (qid, answer) on public.missed_answers to anon, authenticated;

-- Most common missed answers first, per question.
create or replace view reports.missed_answers as
  select qid, answer, count(*) as times, max(created_at) as last_seen
  from public.missed_answers
  group by qid, answer
  order by times desc, last_seen desc;
revoke all on reports.missed_answers from public, anon, authenticated;

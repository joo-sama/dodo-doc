-- Private reports for the owner, read in the Supabase dashboard (Table Editor -> schema "reports", or the SQL editor).
-- The schema is not exposed through the API, and app users cannot read it. No emails or typed answers.
create schema if not exists reports;
revoke all on schema reports from public, anon, authenticated;

-- One row per account: nickname and activity.
create or replace view reports.players as
select
  p.display_name                                   as nickname,
  u.created_at::date                               as joined,
  u.last_sign_in_at::date                          as last_signed_in,
  (select count(*) from public.daily_scores s where s.user_id = u.id)            as days_played,
  (select max(s.date) from public.daily_scores s where s.user_id = u.id)         as last_daily,
  (select count(*) from public.user_games g where g.user_id = u.id)              as games_played,
  (select round(sum(least(greatest(((g.record->>'finishedAt')::bigint - (g.record->>'createdAt')::bigint), 0), 3600000)) / 60000.0)
     from public.user_games g where g.user_id = u.id and g.record ? 'finishedAt') as minutes_played,
  (select max(s.score) from public.daily_scores s where s.user_id = u.id)        as best_score,
  (select count(*) from public.group_members m where m.user_id = u.id)           as groups
from auth.users u
left join public.profiles p on p.id = u.id
order by u.created_at desc;

-- Headline numbers.
create or replace view reports.overview as
select
  (select count(*) from auth.users)                                                   as accounts,
  (select count(*) from auth.users where created_at > now() - interval '7 days')      as new_accounts_7d,
  (select count(*) from auth.users where created_at > now() - interval '30 days')     as new_accounts_30d,
  (select count(distinct user_id) from public.daily_scores where date = current_date)  as players_today,
  (select count(distinct user_id) from public.daily_scores where date > current_date - 7)  as players_7d,
  (select count(distinct user_id) from public.daily_scores where date > current_date - 30) as players_30d,
  (select count(*) from public.user_games)                                             as games_played,
  (select round(sum(least(greatest(((record->>'finishedAt')::bigint - (record->>'createdAt')::bigint), 0), 3600000)) / 3600000.0, 1)
     from public.user_games where record ? 'finishedAt')                               as hours_played,
  (select count(*) from public.groups)                                                 as groups,
  (select count(*) from public.question_flags where status = 'open')                   as open_question_flags;

-- Each day of the official challenge.
create or replace view reports.daily as
select
  date,
  count(*)                                      as players,
  round(avg(score))                             as avg_score,
  max(score)                                    as top_score,
  count(*) filter (where bird = 'chicken')      as chickens,
  count(*) filter (where bird = 'duck')         as ducks,
  count(*) filter (where bird = 'goose')        as geese,
  count(*) filter (where bird = 'swan')         as swans,
  count(*) filter (where bird = 'blackswan')    as black_swans,
  count(*) filter (where bird is null)          as no_bird
from public.daily_scores
group by date
order by date desc;

-- What people play most (synced games, logged-in players only).
create or replace view reports.most_played as
select
  coalesce(record->'config'->>'label', record->'config'->>'mode') as game,
  count(*)                                   as times_played,
  count(distinct user_id)                    as players
from public.user_games
group by 1
order by 2 desc;

-- Mini-games played, from each player's synced progress.
create or replace view reports.minigames as
select
  case g.key when 'stitch' then 'Missing Word' when 'odds' then 'Ballpark' when 'triads' then 'Clinical Triads'
             when 'connections' then 'Connections' when 'detective' then 'Clinical Detective' else g.key end as minigame,
  sum((g.value->>'played')::int)             as times_played,
  count(*)                                   as players
from public.user_kv kv, jsonb_each(kv.value->'minigames') g
where kv.key = 'meta' and kv.value ? 'minigames'
group by 1
order by 2 desc;

-- Questions players have flagged.
create or replace view reports.flags as
select qid, reason, note, attempt, status, created_at::date as flagged_on
from public.question_flags
order by created_at desc;

revoke all on all tables in schema reports from public, anon, authenticated;

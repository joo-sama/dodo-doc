-- is_group_member is only needed by row-level security for logged-in players.
revoke execute on function public.is_group_member(uuid) from anon, public;
grant execute on function public.is_group_member(uuid) to authenticated;

drop policy "Signed-in players can read level history" on public.level_history;
create policy "Players can read level history of non-blocked players" on public.level_history
  for select to authenticated using (
    user_id = (select auth.uid())
    or not exists (
      select 1 from public.blocks b
      where (b.blocker_id = (select auth.uid()) and b.blocked_id = level_history.user_id)
         or (b.blocked_id = (select auth.uid()) and b.blocker_id = level_history.user_id)
    )
  );
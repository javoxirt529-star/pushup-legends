-- ============================================================
-- PUSHUP LEGENDS - Phase 6 migration (run after schema.sql)
-- 1) Fix duel_players SELECT policy so all participants can read each other
-- 2) Add get_duel_state() for usernames + live state
-- ============================================================

-- 1) update duel_players select policy
drop policy if exists "dp_select_part" on public.duel_players;
create policy "dp_select_part" on public.duel_players
  for select to authenticated using (
    exists (
      select 1 from public.duel_players dp2
      where dp2.duel_id = duel_players.duel_id and dp2.user_id = auth.uid()
    )
  );

-- 2) get_duel_state - returns duel + players (with usernames) for participants
create or replace function public.get_duel_state(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
begin
  select * into v_duel from public.duels where id = p_duel_id;
  if not found then raise exception 'no_duel'; end if;
  if not exists (
    select 1 from public.duel_players where duel_id = p_duel_id and user_id = auth.uid()
  ) then
    raise exception 'not_in_duel';
  end if;
  return jsonb_build_object(
    'duel', row_to_json(v_duel),
    'players', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', dp.user_id,
        'username', p.username,
        'reps', dp.reps,
        'finished_at', dp.finished_at
      ) order by dp.reps desc, dp.finished_at asc), '[]'::jsonb)
      from public.duel_players dp
      join public.profiles p on p.id = dp.user_id
      where dp.duel_id = p_duel_id
    )
  );
end;
$$;
grant execute on function public.get_duel_state(uuid) to authenticated;

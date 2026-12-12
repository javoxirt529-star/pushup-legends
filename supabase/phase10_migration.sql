-- ============================================================
-- PUSHUP LEGENDS - Phase 10 migration (run after phase9_migration.sql)
-- (c) Duel free target (5-500) + time limit (30/60/120/300/null)
-- (d) Currency YADRO: wallets + wallet_ledger + award_currency +
--     boss reward (record_rep) + duel reward (duel_rep)
-- Idempotent. Existing checks preserved.
-- ============================================================

-- ---------- (c) DUEL: relax target, add time limit ----------

alter table public.duels drop constraint if exists duels_target_reps_check;
alter table public.duels add constraint duels_target_reps_check check (target_reps between 5 and 500);
alter table public.duels
  add column if not exists time_limit_seconds integer check (time_limit_seconds is null or time_limit_seconds in (30,60,120,300));
alter table public.duels
  add column if not exists deadline timestamptz;

-- recreate create_duel with time limit
drop function if exists public.create_duel(integer, integer);
create or replace function public.create_duel(p_target_reps integer, p_time_limit_seconds integer default null, p_boss_id integer default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_code text;
  v_duel uuid;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_target_reps is null or p_target_reps < 5 or p_target_reps > 500 then raise exception 'bad_target'; end if;
  if p_time_limit_seconds is not null and p_time_limit_seconds not in (30,60,120,300) then raise exception 'bad_time'; end if;
  if p_boss_id is not null and not exists (select 1 from public.bosses where id = p_boss_id) then
    raise exception 'no_boss';
  end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (
      select 1 from public.duels where code = v_code and status in ('waiting','countdown','live')
    );
  end loop;
  insert into public.duels (code, boss_id, target_reps, time_limit_seconds, status, created_by)
  values (v_code, p_boss_id, p_target_reps, p_time_limit_seconds, 'waiting', v_id)
  returning id into v_duel;
  insert into public.duel_players (duel_id, user_id) values (v_duel, v_id);
  return jsonb_build_object('duel_id', v_duel, 'code', v_code);
end;
$$;
grant execute on function public.create_duel(integer, integer, integer) to authenticated;

-- start_duel: set deadline from time_limit
create or replace function public.start_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_count integer; v_tl integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select count(*) into v_count from public.duel_players where duel_id = p_duel_id;
  if v_count < 2 then raise exception 'need_players'; end if;
  select time_limit_seconds into v_tl from public.duels where id = p_duel_id;
  update public.duels
    set status = 'live', started_at = now(),
        deadline = case when v_tl is not null then now() + make_interval(secs => v_tl) else null end
    where id = p_duel_id and status in ('waiting','countdown') and created_by = auth.uid();
  return jsonb_build_object('ok', true, 'status', 'live');
end;
$$;
grant execute on function public.start_duel(uuid) to authenticated;

-- finish_duel: time expiry -> winner = most reps (or null if tie)
create or replace function public.finish_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_top_user uuid;
  v_top_reps integer;
  v_tied integer;
  v_winner uuid := null;
begin
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;
  if v_duel.status not in ('live','countdown') then return jsonb_build_object('winner_id', v_duel.winner_id); end if;
  select user_id, reps into v_top_user, v_top_reps from public.duel_players
    where duel_id = p_duel_id order by reps desc, finished_at asc nulls last limit 1;
  if v_top_user is not null then
    select count(*) into v_tied from public.duel_players
      where duel_id = p_duel_id and reps = v_top_reps;
    if v_tied = 1 then v_winner := v_top_user; end if;
  end if;
  update public.duels set status = 'finished', winner_id = v_winner, finished_at = now() where id = p_duel_id;
  -- award duel currency to winner (min target 10, daily cap handled in award_currency)
  if v_winner is not null and v_duel.target_reps >= 10 then
    perform public.award_currency(v_winner, least(v_duel.target_reps, 100), 'duel', p_duel_id::text);
  end if;
  return jsonb_build_object('winner_id', v_winner);
end;
$$;
grant execute on function public.finish_duel(uuid) to authenticated;

-- duel_rep: check deadline + award on target reach
create or replace function public.duel_rep(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_duel public.duels%rowtype;
  v_dp public.duel_players%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;

  -- time expiry check
  if v_duel.status = 'live' and v_duel.deadline is not null and v_duel.deadline < v_now then
    perform public.finish_duel(p_duel_id);
    select winner_id into v_id from public.duels where id = p_duel_id;
    return jsonb_build_object('reps', 0, 'target', v_duel.target_reps, 'won', false, 'expired', true, 'winner_id', v_duel.winner_id);
  end if;

  if v_duel.status <> 'live' then raise exception 'not_live'; end if;
  select * into v_dp from public.duel_players where duel_id = p_duel_id and user_id = v_id for update;
  if not found then raise exception 'not_in_duel'; end if;
  if v_dp.finished_at is not null then raise exception 'already_done'; end if;

  update public.duel_players set reps = reps + 1
    where duel_id = p_duel_id and user_id = v_id returning * into v_dp;

  if v_dp.reps >= v_duel.target_reps then
    update public.duel_players set finished_at = now() where duel_id = p_duel_id and user_id = v_id;
    update public.duels set status = 'finished', winner_id = v_id, finished_at = now() where id = p_duel_id;
    update public.profiles set xp = xp + 100 where id = v_id;
    insert into public.rep_log (user_id, reps, xp, session_id, source)
    values (v_id, 0, 100, 'duel_' || p_duel_id::text, 'duel');
    -- award currency (min target 10)
    if v_duel.target_reps >= 10 then
      perform public.award_currency(v_id, least(v_duel.target_reps, 100), 'duel', p_duel_id::text);
    end if;
    return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', true, 'currency', least(v_duel.target_reps, 100));
  end if;

  return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', false);
end;
$$;
grant execute on function public.duel_rep(uuid) to authenticated;

-- get_duel_state: add time_limit + deadline + remaining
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
    'remaining', case
      when v_duel.status = 'live' and v_duel.deadline is not null
      then greatest(0, extract(epoch from (v_duel.deadline - clock_timestamp()))::integer)
      else null
    end,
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

-- ---------- (d) CURRENCY: wallets + ledger ----------

create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  total_earned integer not null default 0 check (total_earned >= 0)
);

create table if not exists public.wallet_ledger (
  id bigint primary key generated always as identity,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  reason text not null check (reason in ('boss','duel','shop','admin')),
  ref_id text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_ledger_user_idx on public.wallet_ledger(user_id, created_at desc);
create unique index if not exists wallet_ledger_dedup_idx
  on public.wallet_ledger(user_id, reason, ref_id) where ref_id is not null;

alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "ledger_select_own" on public.wallet_ledger;
create policy "ledger_select_own" on public.wallet_ledger
  for select to authenticated using (user_id = auth.uid());
revoke all on public.wallets from anon, authenticated;
revoke all on public.wallet_ledger from anon, authenticated;
grant select on public.wallets to authenticated;
grant select on public.wallet_ledger to authenticated;

-- DAILY_CURRENCY_CAP = 500
create or replace function public.award_currency(
  p_user uuid, p_delta integer, p_reason text, p_ref_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_earned integer;
  v_remaining integer;
  v_delta integer := p_delta;
  v_inserted boolean;
begin
  -- banned / high anomaly -> no reward
  if exists (
    select 1 from public.profiles where id = p_user and (banned or anomaly_flags > 5)
  ) then return false; end if;

  -- daily cap (500/day positive)
  select coalesce(sum(delta), 0) into v_today_earned from public.wallet_ledger
    where user_id = p_user and delta > 0 and created_at >= current_date;
  v_remaining := 500 - v_today_earned;
  if v_remaining <= 0 then return false; end if;
  if v_delta > v_remaining then v_delta := v_remaining; end if;

  -- idempotent insert (ref_id dedup)
  insert into public.wallet_ledger (user_id, delta, reason, ref_id)
  values (p_user, v_delta, p_reason, p_ref_id)
  on conflict (user_id, reason, ref_id) where ref_id is not null do nothing
  returning true into v_inserted;
  if v_inserted is null then return false; end if;

  -- ensure wallet row exists
  insert into public.wallets (user_id, balance, total_earned)
  values (p_user, v_delta, greatest(v_delta, 0))
  on conflict (user_id) do update set
    balance = public.wallets.balance + v_delta,
    total_earned = public.wallets.total_earned + greatest(v_delta, 0);
  return true;
end;
$$;
-- internal helper: no grant to authenticated (called by other security definer functions)
revoke execute on function public.award_currency(uuid, integer, text, text) from public, anon, authenticated;

-- ---------- handle_new_user: also create wallet ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full text;
  v_email text;
  v_base text;
  v_username text;
begin
  v_full := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'user_fullname',
    split_part(coalesce(new.email, 'jangchi'), '@', 1),
    'Jangchi'
  );
  v_full := left(trim(v_full), 60);
  if char_length(v_full) < 2 then v_full := 'Jangchi'; end if;

  v_email := new.email;
  v_base := lower(regexp_replace(split_part(coalesce(v_email, v_full, 'jangchi'), '@', 1), '[^a-z0-9_]', '', 'g'));
  if char_length(v_base) < 3 then v_base := 'jangchi'; end if;
  v_base := left(v_base, 12);

  v_username := v_base || lpad(floor(random()*10000)::text, 4, '0');
  while exists (select 1 from public.profiles where username = v_username) loop
    v_username := v_base || lpad(floor(random()*10000)::text, 4, '0');
  end loop;

  insert into public.profiles (id, full_name, username)
  values (new.id, v_full, v_username)
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon;

-- ---------- record_rep: award boss currency on first defeat ----------
-- Recreate with currency award (all existing checks preserved).
create or replace function public.record_rep(p_boss_id integer default null, p_session_id text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_now timestamptz := clock_timestamp();
  v_today date := current_date;
  v_old_level integer;
  v_new_level integer;
  v_new_xp integer;
  v_new_pushups integer;
  v_boss public.bosses%rowtype;
  v_bs public.boss_sessions%rowtype;
  v_time_expired boolean := false;
  v_session_reps integer := 0;
  v_minute_reps integer;
  v_today_xp integer;
  v_boss_defeated boolean := false;
  v_xp_gain integer := 5;
  v_streak integer;
  v_bonus integer := 0;
  v_m public.mission_config%rowtype;
  v_dp_pushups integer;
  v_dp_bosses integer;
  v_currency integer := 0;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  if v_profile.last_rep_at is not null
     and extract(epoch from (v_now - v_profile.last_rep_at)) < 0.5 then
    raise exception 'too_fast';
  end if;

  select count(*) into v_minute_reps from public.rep_log
    where user_id = v_id and created_at > v_now - interval '1 minute';
  if v_minute_reps >= 60 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'rate_limit';
  end if;

  select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
    where user_id = v_id and created_at >= v_today;
  if v_today_xp >= 3000 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'daily_cap';
  end if;

  v_old_level := public.get_level(v_profile.xp);

  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level then raise exception 'locked'; end if;

    if p_session_id is not null then
      select * into v_bs from public.boss_sessions
        where session_id = p_session_id and user_id = v_id limit 1;
      if found then
        if v_bs.deadline < v_now then
          v_time_expired := true;
          if v_bs.status = 'active' then
            update public.boss_sessions set status = 'expired' where id = v_bs.id;
          end if;
        end if;
      end if;
    end if;

    if not v_time_expired and not (v_profile.completed @> array[p_boss_id]) then
      select coalesce(sum(reps), 0) into v_session_reps from public.rep_log
        where user_id = v_id and boss_id = p_boss_id
          and session_id = p_session_id and source in ('live','offline');
      if v_session_reps + 1 >= v_boss.hp then
        v_boss_defeated := true;
        v_xp_gain := 5 + v_boss.xp;
        -- award currency (first defeat only; idempotent via session ref)
        if public.award_currency(v_id, v_boss.reward, 'boss', p_session_id) then
          v_currency := v_boss.reward;
        end if;
      end if;
    end if;
  end if;

  v_new_xp := v_profile.xp + v_xp_gain;
  v_new_pushups := v_profile.pushups + 1;
  v_new_level := public.get_level(v_new_xp);

  if v_profile.last_active_date is null or v_profile.last_active_date < v_today - 1 then
    v_streak := 1;
  elsif v_profile.last_active_date = v_today - 1 then
    v_streak := v_profile.streak + 1;
  else
    v_streak := greatest(v_profile.streak, 1);
  end if

  update public.profiles set
    xp = v_new_xp,
    pushups = v_new_pushups,
    last_rep_at = v_now,
    last_active_date = v_today,
    streak = v_streak,
    best_streak = greatest(best_streak, v_streak),
    completed = case
      when v_boss_defeated and not (completed @> array[p_boss_id]) then completed || p_boss_id
      else completed
    end
  where id = v_id;

  if v_boss_defeated and p_session_id is not null then
    update public.boss_sessions set status = 'won', reps_at_outcome = v_session_reps + 1
      where session_id = p_session_id and user_id = v_id and status = 'active';
  end if;

  insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source)
  values (v_id, 1, p_boss_id, v_xp_gain, p_session_id, 'live');

  insert into public.daily_progress (user_id, day, pushups, bosses_defeated)
  values (v_id, v_today, 1, case when v_boss_defeated then 1 else 0 end)
  on conflict (user_id, day) do update set
    pushups = public.daily_progress.pushups + 1,
    bosses_defeated = public.daily_progress.bosses_defeated + (case when v_boss_defeated then 1 else 0 end);

  select pushups, bosses_defeated into v_dp_pushups, v_dp_bosses
    from public.daily_progress where user_id = v_id and day = v_today;

  for v_m in select * from public.mission_config loop
    if not exists (
      select 1 from public.daily_mission_awards
      where user_id = v_id and day = v_today and mission_id = v_m.id
    ) then
      if (v_m.type = 'pushups' and v_dp_pushups >= v_m.target)
         or (v_m.type = 'boss' and v_dp_bosses >= v_m.target) then
        insert into public.daily_mission_awards (user_id, day, mission_id) values (v_id, v_today, v_m.id);
        v_bonus := v_bonus + v_m.bonus_xp;
      end if;
    end if;
  end loop;

  if v_bonus > 0 then
    v_new_xp := v_new_xp + v_bonus;
    update public.profiles set xp = v_new_xp where id = v_id;
    update public.daily_progress set bonus_xp = bonus_xp + v_bonus where user_id = v_id and day = v_today;
    v_new_level := public.get_level(v_new_xp);
  end if;

  perform public.unlock_achievements(v_id, v_new_pushups, v_new_level, v_streak, v_boss_defeated);

  return jsonb_build_object(
    'xp', v_new_xp,
    'pushups', v_new_pushups,
    'level', v_new_level,
    'old_level', v_old_level,
    'leveled_up', v_new_level > v_old_level,
    'boss_defeated', v_boss_defeated,
    'boss_id', p_boss_id,
    'boss_xp', case when v_boss_defeated then v_boss.xp else 0 end,
    'boss_hp', case when p_boss_id is not null then v_boss.hp else 0 end,
    'session_reps', v_session_reps + 1,
    'streak', v_streak,
    'bonus_xp', v_bonus,
    'time_expired', v_time_expired,
    'currency', v_currency
  );
end;
$$;
grant execute on function public.record_rep(integer, text) to authenticated;

-- backfill wallets for existing users
insert into public.wallets (user_id)
select id from public.profiles
where not exists (select 1 from public.wallets w where w.user_id = profiles.id)
on conflict (user_id) do nothing;

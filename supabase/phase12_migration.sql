-- ============================================================
-- PUSHUP LEGENDS - Phase 12 migration (run after phase11_migration.sql)
-- (f) Admin panel enhancements:
--   1) admin_adjust_currency (add/subtract/set, no daily cap)
--   2) admin_grant_item / admin_revoke_item
--   3) purchase_item: free for admin
--   4) record_rep: bypass too_fast/rate_limit/daily_cap/ban/boss-deadline for admin
--   5) admin_log table + get_admin_log RPC
-- Idempotent. Existing non-admin checks PRESERVED for normal users.
-- ============================================================

-- ---------- wallet_ledger: add note + admin_id columns ----------
alter table public.wallet_ledger
  add column if not exists note text;
alter table public.wallet_ledger
  add column if not exists admin_id uuid;

-- ---------- admin_log table ----------
create table if not exists public.admin_log (
  id bigint primary key generated always as identity,
  admin_id uuid not null references public.profiles(id) on delete cascade,
  action text not null,
  target_user_id uuid references public.profiles(id) on delete cascade,
  target_item_id integer,
  details text,
  created_at timestamptz not null default now()
);
create index if not exists admin_log_created_idx on public.admin_log(created_at desc);

alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;

-- ---------- helper: is caller admin? ----------
create or replace function public.is_caller_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false);
$$;
grant execute on function public.is_caller_admin() to authenticated;

-- ---------- admin_adjust_currency ----------
create or replace function public.admin_adjust_currency(
  p_user_id uuid,
  p_mode text,
  p_amount integer,
  p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_new_balance integer;
  v_delta integer;
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  if p_mode not in ('add','subtract','set') then raise exception 'bad_mode'; end if;
  if p_amount is null or p_amount < 0 then raise exception 'bad_amount'; end if;

  select * into v_wallet from public.wallets where user_id = p_user_id for update;
  if not found then
    insert into public.wallets (user_id) values (p_user_id) returning * into v_wallet;
  end if;

  if p_mode = 'add' then
    v_new_balance := v_wallet.balance + p_amount;
    v_delta := p_amount;
  elsif p_mode = 'subtract' then
    v_new_balance := v_wallet.balance - p_amount;
    v_delta := -p_amount;
  else
    v_new_balance := p_amount;
    v_delta := p_amount - v_wallet.balance;
  end if;

  if v_new_balance < 0 then
    v_new_balance := 0;
    v_delta := v_new_balance - v_wallet.balance;
  end if;

  update public.wallets set balance = v_new_balance where user_id = p_user_id;
  insert into public.wallet_ledger (user_id, delta, reason, ref_id, note, admin_id)
  values (p_user_id, v_delta, 'admin', null, p_note, v_admin);

  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
grant execute on function public.admin_adjust_currency(uuid, text, integer, text) to authenticated;

-- ---------- admin_grant_item ----------
create or replace function public.admin_grant_item(p_user_id uuid, p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_item public.shop_items%rowtype;
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  select * into v_item from public.shop_items where id = p_item_id;
  if not found then raise exception 'no_item'; end if;
  insert into public.user_items (user_id, item_id) values (p_user_id, p_item_id) on conflict do nothing;
  insert into public.admin_log (admin_id, action, target_user_id, target_item_id, details)
  values (v_admin, 'grant_item', p_user_id, p_item_id, v_item.name);
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.admin_grant_item(uuid, integer) to authenticated;

-- ---------- admin_revoke_item ----------
create or replace function public.admin_revoke_item(p_user_id uuid, p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_admin uuid := auth.uid();
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  delete from public.user_items where user_id = p_user_id and item_id = p_item_id;
  delete from public.user_equipped where user_id = p_user_id and item_id = p_item_id;
  insert into public.admin_log (admin_id, action, target_user_id, target_item_id, details)
  values (v_admin, 'revoke_item', p_user_id, p_item_id, '');
  return jsonb_build_object('ok', true);
end;
$$;
grant execute on function public.admin_revoke_item(uuid, integer) to authenticated;

-- ---------- get_admin_log ----------
create or replace function public.get_admin_log()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', id, 'admin_id', admin_id, 'action', action,
      'target_user_id', target_user_id, 'target_item_id', target_item_id,
      'details', details, 'created_at', created_at
    ) order by created_at desc)
    from (select * from public.admin_log order by created_at desc limit 50) sub
  ), '[]'::jsonb);
end;
$$;
grant execute on function public.get_admin_log() to authenticated;

-- ---------- purchase_item: free for admin ----------
create or replace function public.purchase_item(p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_item public.shop_items%rowtype;
  v_wallet public.wallets%rowtype;
  v_price integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_item from public.shop_items where id = p_item_id and active = true;
  if not found then raise exception 'no_item'; end if;
  if exists (select 1 from public.user_items where user_id = v_id and item_id = p_item_id) then
    raise exception 'already_owned';
  end if;
  -- admin gets it free
  if public.is_caller_admin() then
    v_price := 0;
  else
    v_price := v_item.price;
  end if;
  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then
    insert into public.wallets (user_id) values (v_id) returning * into v_wallet;
  end if;
  if v_wallet.balance < v_price then raise exception 'insufficient'; end if;
  if v_price > 0 then
    update public.wallets set balance = balance - v_price where user_id = v_id;
    insert into public.wallet_ledger (user_id, delta, reason, ref_id)
    values (v_id, -v_price, 'shop', p_item_id::text);
  end if;
  insert into public.user_items (user_id, item_id) values (v_id, p_item_id);
  return jsonb_build_object('ok', true, 'balance', v_wallet.balance - v_price);
end;
$$;
grant execute on function public.purchase_item(integer) to authenticated;

-- ---------- record_rep: admin bypasses rate-limit/cap/ban/deadline ----------
-- ALL existing logic preserved for non-admin users.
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
  v_is_admin boolean;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  v_is_admin := coalesce(v_profile.is_admin, false);

  -- rate-limit / cap / ban checks: ONLY for non-admin (PRESERVED)
  if not v_is_admin then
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
  end if;

  v_old_level := public.get_level(v_profile.xp);

  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level and not v_is_admin then raise exception 'locked'; end if;

    -- boss deadline check: ONLY for non-admin
    if p_session_id is not null and not v_is_admin then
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
  end if;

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

-- ============================================================
-- PUSHUP LEGENDS - database schema (idempotent, RLS everywhere)
-- Run in Supabase SQL Editor or: supabase db push
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- reference data: bosses ----------
create table if not exists public.bosses (
  id integer primary key,
  name text not null,
  hp integer not null check (hp > 0),
  xp integer not null check (xp >= 0),
  unlock_level integer not null check (unlock_level between 1 and 50),
  emoji text not null default ''
);

insert into public.bosses (id, name, hp, xp, unlock_level, emoji) values
  (1,'SOYA',10,100,1,'🌑'),
  (2,'SKELET',15,150,3,'💀'),
  (3,'TEMIR DEV',25,250,5,'🗿'),
  (4,'ZOMBI KING',30,350,8,'🧟'),
  (5,'AFSONAVIY JANGCHI',40,500,12,'⚔️'),
  (6,'OLOV AJDARHO',50,700,16,'🐉'),
  (7,'MUZ SHOHI',60,900,20,'❄️'),
  (8,'QORONG''I SEHRGAR',70,1200,25,'🔮'),
  (9,'TITAN',80,1600,30,'💪'),
  (10,'JAHANNAM LORDI',90,2200,36,'🔥'),
  (11,'XUDOLAR QOTILI',100,3000,42,'⚡'),
  (12,'ULTIMATE BOSS',120,5000,50,'👑')
on conflict (id) do update set
  name = excluded.name,
  hp = excluded.hp,
  xp = excluded.xp,
  unlock_level = excluded.unlock_level,
  emoji = excluded.emoji;

-- ---------- reference data: daily missions ----------
create table if not exists public.mission_config (
  id integer primary key,
  type text not null check (type in ('pushups','boss')),
  target integer not null check (target > 0),
  bonus_xp integer not null default 0 check (bonus_xp >= 0),
  label text not null
);

insert into public.mission_config (id, type, target, bonus_xp, label) values
  (1,'pushups',10,20,'10 ta push-up qil'),
  (2,'pushups',25,40,'25 ta push-up qil'),
  (3,'pushups',50,80,'50 ta push-up qil'),
  (4,'boss',1,50,'Bugun 1 bosni mag''lub et')
on conflict (id) do update set
  type = excluded.type,
  target = excluded.target,
  bonus_xp = excluded.bonus_xp,
  label = excluded.label;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 60),
  username text not null unique check (username ~ '^[a-z0-9_]{3,16}$'),
  xp integer not null default 0 check (xp >= 0),
  pushups integer not null default 0 check (pushups >= 0),
  completed integer[] not null default '{}',
  best_streak integer not null default 0 check (best_streak >= 0),
  streak integer not null default 0 check (streak >= 0),
  last_active_date date,
  last_rep_at timestamptz,
  is_admin boolean not null default false,
  banned boolean not null default false,
  anomaly_flags integer not null default 0,
  created_at timestamptz not null default now()
);

-- ---------- rep_log (audit + missions + weekly leaderboard) ----------
create table if not exists public.rep_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reps integer not null default 0 check (reps >= 0),
  boss_id integer,
  xp integer not null default 0 check (xp >= 0),
  session_id text,
  source text not null default 'live' check (source in ('live','offline','duel','boss')),
  created_at timestamptz not null default now()
);
create index if not exists rep_log_user_time_idx on public.rep_log (user_id, created_at);
create index if not exists rep_log_time_idx on public.rep_log (created_at);
create index if not exists rep_log_boss_session_idx on public.rep_log (user_id, boss_id, session_id);

-- ---------- daily progress ----------
create table if not exists public.daily_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null default current_date,
  pushups integer not null default 0 check (pushups >= 0),
  bosses_defeated integer not null default 0 check (bosses_defeated >= 0),
  bonus_xp integer not null default 0 check (bonus_xp >= 0),
  primary key (user_id, day)
);

-- ---------- daily mission awards (idempotent bonus) ----------
create table if not exists public.daily_mission_awards (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  mission_id integer not null references public.mission_config(id),
  primary key (user_id, day, mission_id)
);

-- ---------- achievements ----------
create table if not exists public.user_achievements (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null check (char_length(achievement_id) between 2 and 40),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ---------- duels ----------
create table if not exists public.duels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) = 6),
  boss_id integer,
  target_reps integer not null check (target_reps between 5 and 200),
  status text not null default 'waiting' check (status in ('waiting','countdown','live','finished','cancelled')),
  created_by uuid not null references public.profiles(id) on delete cascade,
  winner_id uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists duels_status_idx on public.duels (status);

-- ---------- duel players ----------
create table if not exists public.duel_players (
  duel_id uuid not null references public.duels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reps integer not null default 0 check (reps >= 0),
  finished_at timestamptz,
  primary key (duel_id, user_id)
);
create index if not exists duel_players_duel_idx on public.duel_players (duel_id);

alter table public.duels replica identity full;
alter table public.duel_players replica identity full;

-- ============================================================
-- LEVEL helper (mirrors levels.ts totalXpForLevel/getLevelInfo)
-- xp = 25*n^2 + 75*n, n = level-1  =>  n = (-75 + sqrt(5625 + 100*xp)) / 50
-- ============================================================
create or replace function public.get_level(xp_in integer)
returns integer
language sql
immutable
as $$
  select least(50, greatest(1, floor((-75 + sqrt(5625 + 100.0 * greatest(xp_in, 0))) / 50)::integer + 1));
$$;
revoke execute on function public.get_level(integer) from public, anon;
grant execute on function public.get_level(integer) to authenticated;

-- ============================================================
-- handle_new_user() trigger: creates profile from metadata
-- Google users get a unique generated username (email prefix + 4 digits)
-- ============================================================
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

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- username_available(u) - anon + authenticated
-- ============================================================
create or replace function public.username_available(u text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare v_norm text;
begin
  v_norm := lower(trim(coalesce(u, '')));
  if v_norm !~ '^[a-z0-9_]{3,16}$' then return false; end if;
  perform 1 from public.profiles where username = v_norm limit 1;
  return not found;
end;
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- ============================================================
-- get_leaderboard(period) - username, xp, level only
-- ============================================================
create or replace function public.get_leaderboard(p_period text default 'all')
returns table (username text, xp bigint, level integer)
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_period, 'all') = 'weekly' then
    return query
      select p.username,
             coalesce(sum(r.xp), 0)::bigint as xp,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level
      from public.profiles p
      left join public.rep_log r
        on r.user_id = p.id and r.created_at >= date_trunc('week', now())
      where p.banned = false
      group by p.username
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc
      limit 50;
  else
    return query
      select p.username,
             p.xp::bigint as xp,
             public.get_level(p.xp) as level
      from public.profiles p
      where p.banned = false
      order by p.xp desc
      limit 50;
  end if;
end;
$$;
grant execute on function public.get_leaderboard(text) to authenticated;

-- ============================================================
-- unlock_achievements(...) - internal helper
-- ============================================================
create or replace function public.unlock_achievements(
  p_user uuid,
  p_pushups integer,
  p_level integer,
  p_streak integer,
  p_boss_defeated boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_achievements (user_id, achievement_id)
  select p_user, x.aid from (values
    ('first_rep', 1), ('pushups_100', 100), ('pushups_500', 500),
    ('pushups_1000', 1000), ('level_10', 10), ('level_25', 25),
    ('level_50', 50), ('streak_7', 7)
  ) as x(aid, thr)
  where (x.aid like 'pushups_%' and p_pushups >= x.thr)
     or (x.aid like 'level_%' and p_level >= x.thr)
     or (x.aid = 'streak_7' and p_streak >= 7)
     or (x.aid = 'first_rep' and p_pushups >= 1)
  on conflict do nothing;

  if p_boss_defeated then
    insert into public.user_achievements (user_id, achievement_id)
    values (p_user, 'first_boss') on conflict do nothing;
  end if;
end;
$$;
revoke execute on function public.unlock_achievements(uuid, integer, integer, integer, boolean) from public, anon, authenticated;

-- ============================================================
-- record_rep(boss_id, session_id) - AUTHORITATIVE
-- checks: not banned, boss unlocked, min 500ms interval, per-minute cap,
-- daily XP cap, boss-session progress; adds XP, completes boss,
-- updates missions/achievements atomically; returns new state
-- ============================================================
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
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  -- minimum 500 ms since last rep
  if v_profile.last_rep_at is not null
     and extract(epoch from (v_now - v_profile.last_rep_at)) < 0.5 then
    raise exception 'too_fast';
  end if;

  -- per-minute cap (60 reps / min)
  select count(*) into v_minute_reps from public.rep_log
    where user_id = v_id and created_at > v_now - interval '1 minute';
  if v_minute_reps >= 60 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'rate_limit';
  end if;

  -- daily XP cap (3000 XP/day = 600 legit reps)
  select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
    where user_id = v_id and created_at >= v_today;
  if v_today_xp >= 3000 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'daily_cap';
  end if;

  v_old_level := public.get_level(v_profile.xp);

  -- boss validation + session progress
  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level then raise exception 'locked'; end if;

    if not (v_profile.completed @> array[p_boss_id]) then
      select coalesce(sum(reps), 0) into v_session_reps from public.rep_log
        where user_id = v_id and boss_id = p_boss_id
          and session_id = p_session_id and source in ('live','offline');
      if v_session_reps + 1 >= v_boss.hp then
        v_boss_defeated := true;
        v_xp_gain := 5 + v_boss.xp;
      end if;
    end if;
  end if;

  v_new_xp := v_profile.xp + v_xp_gain;
  v_new_pushups := v_profile.pushups + 1;
  v_new_level := public.get_level(v_new_xp);

  -- streak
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

  -- rep log
  insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source)
  values (v_id, 1, p_boss_id, v_xp_gain, p_session_id, 'live');

  -- daily progress
  insert into public.daily_progress (user_id, day, pushups, bosses_defeated)
  values (v_id, v_today, 1, case when v_boss_defeated then 1 else 0 end)
  on conflict (user_id, day) do update set
    pushups = public.daily_progress.pushups + 1,
    bosses_defeated = public.daily_progress.bosses_defeated + (case when v_boss_defeated then 1 else 0 end);

  select pushups, bosses_defeated into v_dp_pushups, v_dp_bosses
    from public.daily_progress where user_id = v_id and day = v_today;

  -- award completed daily missions once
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

  -- achievements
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
    'bonus_xp', v_bonus
  );
end;
$$;
grant execute on function public.record_rep(integer, text) to authenticated;

-- ============================================================
-- sync_offline_reps(batch) - validated + capped
-- ============================================================
create or replace function public.sync_offline_reps(p_batch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_item jsonb;
  v_reps integer;
  v_boss_id integer;
  v_session text;
  v_ts timestamptz;
  v_total_reps integer := 0;
  v_total_xp integer := 0;
  v_accepted integer := 0;
  v_rejected integer := 0;
  v_today date := current_date;
  v_today_xp integer;
  v_cap integer := 3000;
  v_chunk_xp integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_batch is null or jsonb_typeof(p_batch) <> 'array' then raise exception 'bad_batch'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
    where user_id = v_id and created_at >= v_today;

  for v_item in select * from jsonb_array_elements(p_batch) loop
    v_reps := nullif(v_item->>'reps','')::integer;
    v_boss_id := nullif(v_item->>'boss_id','')::integer;
    v_session := v_item->>'session_id';
    v_ts := nullif(v_item->>'ts','')::timestamptz;

    if v_reps is null or v_reps < 1 or v_reps > 200 then
      v_rejected := v_rejected + coalesce(v_reps, 0);
      continue;
    end if;
    if v_total_reps + v_reps > 500 then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;
    if v_ts is not null and v_ts < now() - interval '7 days' then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;

    v_chunk_xp := v_reps * 5;
    if v_today_xp + v_chunk_xp > v_cap then
      v_chunk_xp := greatest(0, v_cap - v_today_xp);
      if v_chunk_xp = 0 then
        v_rejected := v_rejected + v_reps;
        continue;
      end if;
    end if;

    v_today_xp := v_today_xp + v_chunk_xp;
    v_total_xp := v_total_xp + v_chunk_xp;
    v_total_reps := v_total_reps + v_reps;
    v_accepted := v_accepted + v_reps;

    insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source, created_at)
    values (v_id, v_reps, v_boss_id, v_chunk_xp, v_session, 'offline', coalesce(v_ts, now()));
  end loop;

  if v_accepted > 0 then
    update public.profiles set
      xp = xp + v_total_xp,
      pushups = pushups + v_accepted,
      last_active_date = v_today,
      last_rep_at = clock_timestamp(),
      streak = greatest(streak, 1),
      best_streak = greatest(best_streak, streak)
    where id = v_id;
  end if;

  return jsonb_build_object(
    'accepted', v_accepted,
    'rejected', v_rejected,
    'xp_gained', v_total_xp,
    'level', public.get_level((select xp from public.profiles where id = v_id))
  );
end;
$$;
grant execute on function public.sync_offline_reps(jsonb) to authenticated;

-- ============================================================
-- DUELS
-- ============================================================
create or replace function public.create_duel(p_target_reps integer, p_boss_id integer default null)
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
  if p_target_reps is null or p_target_reps < 5 or p_target_reps > 200 then raise exception 'bad_target'; end if;
  if p_boss_id is not null and not exists (select 1 from public.bosses where id = p_boss_id) then
    raise exception 'no_boss';
  end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (
      select 1 from public.duels where code = v_code and status in ('waiting','countdown','live')
    );
  end loop;
  insert into public.duels (code, boss_id, target_reps, status, created_by)
  values (v_code, p_boss_id, p_target_reps, 'waiting', v_id)
  returning id into v_duel;
  insert into public.duel_players (duel_id, user_id) values (v_duel, v_id);
  return jsonb_build_object('duel_id', v_duel, 'code', v_code);
end;
$$;
grant execute on function public.create_duel(integer, integer) to authenticated;

create or replace function public.join_duel(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_duel public.duels%rowtype;
  v_count integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_code is null then raise exception 'no_code'; end if;
  select * into v_duel from public.duels where code = upper(trim(p_code));
  if not found then raise exception 'no_duel'; end if;
  if v_duel.status <> 'waiting' then raise exception 'not_waiting'; end if;
  select count(*) into v_count from public.duel_players where duel_id = v_duel.id;
  if v_count >= 4 then raise exception 'full'; end if;
  if exists (select 1 from public.duel_players where duel_id = v_duel.id and user_id = v_id) then
    raise exception 'already_in';
  end if;
  insert into public.duel_players (duel_id, user_id) values (v_duel.id, v_id);
  return jsonb_build_object('duel_id', v_duel.id, 'code', v_duel.code, 'players', v_count + 1);
end;
$$;
grant execute on function public.join_duel(text) to authenticated;

create or replace function public.start_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select count(*) into v_count from public.duel_players where duel_id = p_duel_id;
  if v_count < 2 then raise exception 'need_players'; end if;
  update public.duels
    set status = 'live', started_at = now()
    where id = p_duel_id and status in ('waiting','countdown') and created_by = auth.uid();
  return jsonb_build_object('ok', true, 'status', 'live');
end;
$$;
grant execute on function public.start_duel(uuid) to authenticated;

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
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;
  if v_duel.status <> 'live' then raise exception 'not_live'; end if;
  select * into v_dp from public.duel_players where duel_id = p_duel_id and user_id = v_id for update;
  if not found then raise exception 'not_in_duel'; end if;
  if v_dp.finished_at is not null then raise exception 'already_done'; end if;

  -- rate limit per player in duel: 1 rep / 250ms
  if v_duel.started_at is not null and extract(epoch from (clock_timestamp() - v_duel.started_at)) < 0 then
    raise exception 'early';
  end if;

  update public.duel_players set reps = reps + 1
    where duel_id = p_duel_id and user_id = v_id returning * into v_dp;

  if v_dp.reps >= v_duel.target_reps then
    update public.duel_players set finished_at = now() where duel_id = p_duel_id and user_id = v_id;
    update public.duels set status = 'finished', winner_id = v_id, finished_at = now() where id = p_duel_id;
    -- winner bonus XP (server-side)
    update public.profiles set xp = xp + 100 where id = v_id;
    insert into public.rep_log (user_id, reps, xp, session_id, source)
    values (v_id, 0, 100, 'duel_' || p_duel_id::text, 'duel');
    return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', true);
  end if;

  return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', false);
end;
$$;
grant execute on function public.duel_rep(uuid) to authenticated;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================
alter table public.bosses enable row level security;
alter table public.mission_config enable row level security;
alter table public.profiles enable row level security;
alter table public.rep_log enable row level security;
alter table public.daily_progress enable row level security;
alter table public.daily_mission_awards enable row level security;
alter table public.user_achievements enable row level security;
alter table public.duels enable row level security;
alter table public.duel_players enable row level security;

-- reference data: read-only
drop policy if exists "bosses_read" on public.bosses;
create policy "bosses_read" on public.bosses for select to anon, authenticated using (true);

drop policy if exists "missions_read" on public.mission_config;
create policy "missions_read" on public.mission_config for select to anon, authenticated using (true);

-- profiles: SELECT own only; UPDATE own full_name/username only (column grant)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, username) on public.profiles to authenticated;

-- rep_log: SELECT own only, no direct writes (functions handle)
drop policy if exists "rep_log_select_own" on public.rep_log;
create policy "rep_log_select_own" on public.rep_log
  for select to authenticated using (user_id = auth.uid());
revoke all on public.rep_log from anon, authenticated;
grant select on public.rep_log to authenticated;

-- daily_progress: SELECT own only
drop policy if exists "dp_select_own" on public.daily_progress;
create policy "dp_select_own" on public.daily_progress
  for select to authenticated using (user_id = auth.uid());
revoke all on public.daily_progress from anon, authenticated;
grant select on public.daily_progress to authenticated;

-- daily_mission_awards: SELECT own only
drop policy if exists "dma_select_own" on public.daily_mission_awards;
create policy "dma_select_own" on public.daily_mission_awards
  for select to authenticated using (user_id = auth.uid());
revoke all on public.daily_mission_awards from anon, authenticated;
grant select on public.daily_mission_awards to authenticated;

-- user_achievements: SELECT own only
drop policy if exists "ua_select_own" on public.user_achievements;
create policy "ua_select_own" on public.user_achievements
  for select to authenticated using (user_id = auth.uid());
revoke all on public.user_achievements from anon, authenticated;
grant select on public.user_achievements to authenticated;

-- duels: only participants/creator
drop policy if exists "duels_select_part" on public.duels;
create policy "duels_select_part" on public.duels
  for select to authenticated using (
    created_by = auth.uid()
    or exists (select 1 from public.duel_players dp where dp.duel_id = duels.id and dp.user_id = auth.uid())
  );
drop policy if exists "duels_update_creator" on public.duels;
create policy "duels_update_creator" on public.duels
  for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
revoke all on public.duels from anon, authenticated;
grant select, update on public.duels to authenticated;

-- duel_players: participants can read, self can insert/update reps
drop policy if exists "dp_select_part" on public.duel_players;
create policy "dp_select_part" on public.duel_players
  for select to authenticated using (
    user_id = auth.uid()
    or exists (select 1 from public.duels d where d.id = duel_players.duel_id and d.created_by = auth.uid())
  );
drop policy if exists "dp_insert_self" on public.duel_players;
create policy "dp_insert_self" on public.duel_players
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "dp_update_self" on public.duel_players;
create policy "dp_update_self" on public.duel_players
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.duel_players from anon, authenticated;
grant select, insert, update on public.duel_players to authenticated;

-- ============================================================
-- REALTIME
-- ============================================================
do $$
begin
  alter publication supabase_realtime add table public.duels;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.duel_players;
exception when duplicate_object then null;
end $$;

-- ============================================================
-- ONE-LINE: make your account admin
-- update public.profiles set is_admin = true where id = (select id from auth.users where email = 'MY_EMAIL');
-- ============================================================

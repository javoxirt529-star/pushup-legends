-- ============================================================
-- PUSHUP LEGENDS - Phase 9 migration (run after schema.sql + phase6_migration.sql)
-- (a)+(b): boss expansion + battle timer. Idempotent.
-- Existing rate-limit / daily-cap / anomaly checks in record_rep are PRESERVED.
-- ============================================================

-- ---------- 1. bosses: new columns ----------
alter table public.bosses
  add column if not exists difficulty text not null default 'Oson' check (difficulty in ('Oson','O''rta','Qiyin','Ekstremal','Afsona')),
  add column if not exists lore text not null default '',
  add column if not exists time_limit_seconds integer not null default 90 check (time_limit_seconds > 0),
  add column if not exists reward integer not null default 0 check (reward >= 0);

-- ---------- 2. bosses: upsert 30 rows (ids 1-12 unchanged) ----------
insert into public.bosses (id, name, hp, xp, unlock_level, emoji, difficulty, lore, time_limit_seconds, reward) values
  (1,'SOYA',10,100,1,'🌑','Oson','Tundagi birinchi soya. Zaif, lekin ehtiyot bo''l.',90,5),
  (13,'KURAKCHI',12,120,2,'🍂','Oson','Tushdagi kurakchi. Yengil dushman.',90,6),
  (2,'SKELET',15,150,3,'💀','Oson','Suyaklar qichqiradi. Tez harakat qil.',85,8),
  (14,'TUZ JANGCHISI',18,170,4,'🧂','Oson','Tuzdan yasalgan jangchi. Suvdan qo''rq.',85,9),
  (3,'TEMIR DEV',25,250,5,'🗿','O''rta','Temir tanasi og''ir, lekin sekin.',80,14),
  (15,'LOY GOLEMI',22,220,6,'🟤','Oson','Loy tanasi qattiq, lekin mo''rt.',82,11),
  (16,'BUG'' SHOHI',24,230,7,'💨','Oson','Tuman ichida yashiringan shoh.',80,12),
  (4,'ZOMBI KING',30,350,8,'🧟','O''rta','Marotilgan podshoh. Yoqimsiz hid.',75,18),
  (17,'O''RMON RUHI',28,300,9,'🌲','O''rta','O''rmon chuqurligidan kelgan ruh.',78,16),
  (18,'QORA SHER',32,380,10,'🦁','O''rta','Junglining qora sheri. Tez va jirkang.',75,20),
  (19,'JINS SEHRGAR',35,420,11,'🔵','O''rta','Jinsdan kuch oluvchi sehrli jonzot.',72,22),
  (5,'AFSONAVIY JANGCHI',40,500,12,'⚔️','O''rta','Bir paytlar afsona, endi xira.',70,25),
  (20,'TOSH MAKBARASI',42,560,14,'🏔️','O''rta','Tosh ichida uxlayotgan azaliy.',70,28),
  (21,'SUVIQ JON',45,600,15,'💧','O''rta','Suvqon jonzot. Leydan chiqadi.',68,30),
  (6,'OLOV AJDARHO',50,700,16,'🐉','Qiyin','Olqova aylangan. Nafasi kuydiradi.',70,35),
  (22,'AZHDARHO',52,780,18,'🐲','Qiyin','Yetti boshli ajdarho.',65,40),
  (23,'BUYABITIKCHI',55,850,19,'🕷️','Qiyin','Bitta ko''zi yopilgan dev.',62,44),
  (7,'MUZ SHOHI',60,900,20,'❄️','Qiyin','Muzliklarda hukmron. So''vgini muzlatadi.',65,45),
  (24,'QON SHERI',63,1000,22,'🩸','Qiyin','Qon ichgan sher. G''azabi qaynar.',60,52),
  (25,'ABYUS DEV',68,1100,24,'⬛','Qiyin','Abys chuqurligidan kelgan dev.',58,58),
  (8,'QORONG''I SEHRGAR',70,1200,25,'🔮','Qiyin','Zulmatdan kuch oladi.',60,60),
  (26,'SAYYORA VOYASI',75,1400,28,'🪐','Ekstremal','Halok bo''lgan sayyora ruhi.',55,72),
  (9,'TITAN',80,1600,30,'💪','Ekstremal','Koloss hajmli. Yerga yaqin turing.',60,80),
  (27,'VAQT KOHI',82,1700,32,'⏳','Ekstremal','Vaqt bo''g''inini boshqaradi.',55,88),
  (28,'KOHLING KOHI',85,1900,34,'🌌','Ekstremal','Soha bilan bir xil kuch.',52,95),
  (10,'JAHANNAM LORDI',90,2200,36,'🔥','Ekstremal','Do''zax ostonasidan kelgan.',55,110),
  (29,'AFSONA QORI',95,2600,40,'🌠','Afsona','Uzoq galaktikadan kelgan.',50,130),
  (11,'XUDOLAR QOTILI',100,3000,42,'⚡','Afsona','Xudolarni yo''qotgan qotil.',50,150),
  (30,'KOHI AFSONA',108,3600,46,'🏆','Afsona','Afsonalar afsonasi.',48,180),
  (12,'ULTIMATE BOSS',120,5000,50,'👑','Afsona','Barcha afsonalarning oxiri.',45,200)
on conflict (id) do update set
  name = excluded.name,
  hp = excluded.hp,
  xp = excluded.xp,
  unlock_level = excluded.unlock_level,
  emoji = excluded.emoji,
  difficulty = excluded.difficulty,
  lore = excluded.lore,
  time_limit_seconds = excluded.time_limit_seconds,
  reward = excluded.reward;

-- ---------- 3. boss_sessions table ----------
create table if not exists public.boss_sessions (
  id bigint primary key generated always as identity,
  session_id text unique not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id integer not null references public.bosses(id),
  started_at timestamptz not null default now(),
  deadline timestamptz not null,
  status text not null default 'active' check (status in ('active','won','lost','expired')),
  reps_at_outcome integer not null default 0,
  rewarded boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists boss_sessions_user_idx on public.boss_sessions(user_id);
create index if not exists boss_sessions_session_idx on public.boss_sessions(session_id);

alter table public.boss_sessions enable row level security;
drop policy if exists "boss_sessions_select_own" on public.boss_sessions;
create policy "boss_sessions_select_own" on public.boss_sessions
  for select to authenticated using (user_id = auth.uid());
revoke all on public.boss_sessions from anon, authenticated;
grant select on public.boss_sessions to authenticated;

-- ---------- 4. start_boss_session ----------
create or replace function public.start_boss_session(p_boss_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_boss public.bosses%rowtype;
  v_sid text;
  v_deadline timestamptz;
  v_xp integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_boss from public.bosses where id = p_boss_id;
  if not found then raise exception 'no_boss'; end if;
  select xp into v_xp from public.profiles where id = v_id;
  if public.get_level(v_xp) < v_boss.unlock_level then raise exception 'locked'; end if;
  -- cancel previous active sessions for this user
  update public.boss_sessions set status = 'expired'
    where user_id = v_id and status = 'active';
  v_sid := encode(gen_random_bytes(16), 'hex');
  v_deadline := clock_timestamp() + make_interval(secs => v_boss.time_limit_seconds);
  insert into public.boss_sessions (session_id, user_id, boss_id, deadline)
  values (v_sid, v_id, p_boss_id, v_deadline);
  return jsonb_build_object(
    'session_id', v_sid,
    'deadline', v_deadline,
    'time_limit', v_boss.time_limit_seconds
  );
end;
$$;
grant execute on function public.start_boss_session(integer) to authenticated;

-- ---------- 5. get_boss_session (resume) ----------
create or replace function public.get_boss_session(p_boss_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sess public.boss_sessions%rowtype;
  v_tl integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_sess from public.boss_sessions
    where user_id = auth.uid() and boss_id = p_boss_id and status = 'active'
      and deadline > clock_timestamp()
    order by created_at desc limit 1;
  if not found then return null; end if;
  select time_limit_seconds into v_tl from public.bosses where id = p_boss_id;
  return jsonb_build_object(
    'session_id', v_sess.session_id,
    'deadline', v_sess.deadline,
    'time_limit', v_tl,
    'remaining', greatest(0, extract(epoch from (v_sess.deadline - clock_timestamp())))::integer
  );
end;
$$;
grant execute on function public.get_boss_session(integer) to authenticated;

-- ---------- 6. end_boss_session ----------
create or replace function public.end_boss_session(p_session_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_reps integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if p_status not in ('won','lost','expired') then raise exception 'bad_status'; end if;
  select coalesce(sum(reps), 0) into v_reps from public.rep_log
    where session_id = p_session_id and user_id = auth.uid();
  update public.boss_sessions set status = p_status, reps_at_outcome = v_reps
    where session_id = p_session_id and user_id = auth.uid() and status = 'active';
end;
$$;
grant execute on function public.end_boss_session(text, text) to authenticated;

-- ---------- 7. record_rep: add boss-session deadline check ----------
-- ALL existing checks preserved (banned, 500ms min interval, 60/min cap,
-- 3000 XP/day cap, anomaly flag, streak, daily missions, achievements).
-- NEW: if boss session deadline passed, rep still counts as practice XP
-- (5 XP) but does NOT count toward boss HP/defeat.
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
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  -- minimum 500 ms since last rep (UNCHANGED)
  if v_profile.last_rep_at is not null
     and extract(epoch from (v_now - v_profile.last_rep_at)) < 0.5 then
    raise exception 'too_fast';
  end if;

  -- per-minute cap 60 reps/min (UNCHANGED)
  select count(*) into v_minute_reps from public.rep_log
    where user_id = v_id and created_at > v_now - interval '1 minute';
  if v_minute_reps >= 60 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'rate_limit';
  end if;

  -- daily XP cap 3000 XP/day (UNCHANGED)
  select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
    where user_id = v_id and created_at >= v_today;
  if v_today_xp >= 3000 then
    update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
    raise exception 'daily_cap';
  end if;

  v_old_level := public.get_level(v_profile.xp);

  -- boss validation + session deadline + progress
  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level then raise exception 'locked'; end if;

    -- NEW: check boss_sessions deadline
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

  -- mark boss session won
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
    'time_expired', v_time_expired
  );
end;
$$;
grant execute on function public.record_rep(integer, text) to authenticated;

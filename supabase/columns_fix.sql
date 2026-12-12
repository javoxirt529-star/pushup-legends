-- ============================================================
-- PUSHUP LEGENDS - yetishmayotgan ustunlarni qo'shish (xavfsiz, qayta ishga tushsa ham bo'ladi)
-- Sabab: bazadagi 'profiles' jadvali schema.sql dan eski/qisqa bo'lib qolgan
-- ("column banned does not exist" xatosi).
-- Supabase SQL Editor ga to'liq paste -> Run
-- ============================================================

alter table public.profiles
  add column if not exists pushups integer not null default 0,
  add column if not exists completed integer[] not null default '{}',
  add column if not exists best_streak integer not null default 0,
  add column if not exists streak integer not null default 0,
  add column if not exists last_active_date date,
  add column if not exists last_rep_at timestamptz,
  add column if not exists is_admin boolean not null default false,
  add column if not exists banned boolean not null default false,
  add column if not exists anomaly_flags integer not null default 0;

alter table public.rep_log
  add column if not exists reps integer not null default 0,
  add column if not exists boss_id integer,
  add column if not exists xp integer not null default 0,
  add column if not exists session_id text,
  add column if not exists source text not null default 'live';

alter table public.daily_progress
  add column if not exists pushups integer not null default 0,
  add column if not exists bosses_defeated integer not null default 0,
  add column if not exists bonus_xp integer not null default 0;

-- Tekshiruv: hammasi bormi? (3 ta qator chiqishi kerak, har birida missing = bo'sh)
select 'profiles' as tbl,
       array(select c from unnest(array['id','full_name','username','xp','pushups','completed','best_streak','streak','last_active_date','last_rep_at','is_admin','banned','anomaly_flags']) c
             where c not in (select column_name from information_schema.columns where table_schema='public' and table_name='profiles')) as missing
union all
select 'rep_log',
       array(select c from unnest(array['id','user_id','reps','boss_id','xp','session_id','source','created_at']) c
             where c not in (select column_name from information_schema.columns where table_schema='public' and table_name='rep_log'))
union all
select 'daily_progress',
       array(select c from unnest(array['user_id','day','pushups','bosses_defeated','bonus_xp']) c
             where c not in (select column_name from information_schema.columns where table_schema='public' and table_name='daily_progress'));

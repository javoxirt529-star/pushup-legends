-- ============================================================
-- PUSHUP LEGENDS - Phase 13 security audit & hardening (idempotent)
-- (h) Security: RLS audit view, ensure RLS on all tables,
--     service_role grants, public-read catalog confirmation.
-- Run AFTER schema.sql + phase6/9/10/11/12 migrations.
-- ============================================================

-- ---------- 1. RLS audit view ----------
-- Shows every public table with RLS status + policy count.
-- Query: select * from public.rls_audit order by table_name;
create or replace view public.rls_audit as
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  (select count(*) from pg_catalog.pg_policy p
     where p.schemaname = 'public' and p.tablename = c.relname) as policy_count
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

grant select on public.rls_audit to authenticated;

-- ---------- 2. Ensure RLS enabled on ALL public tables ----------
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table if exists public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- ---------- 3. service_role grants (fixes "permission denied") ----------
-- service_role bypasses RLS but still needs table/sequence privileges.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- future tables created by migrations
alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;

-- ---------- 4. Confirm public-read catalogs (idempotent re-affirm) ----------
-- These should already exist from earlier migrations; this is a safety net.

-- bosses: readable by everyone, no writes for clients
drop policy if exists "bosses_read" on public.bosses;
create policy "bosses_read" on public.bosses
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.bosses from anon, authenticated;

-- mission_config: readable by everyone
drop policy if exists "missions_read" on public.mission_config;
create policy "missions_read" on public.mission_config
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.mission_config from anon, authenticated;

-- shop_items: readable by everyone (catalog)
drop policy if exists "shop_items_read" on public.shop_items;
create policy "shop_items_read" on public.shop_items
  for select to anon, authenticated using (true);
revoke insert, update, delete on public.shop_items from anon, authenticated;

-- ---------- 5. Confirm user-private tables (select own only) ----------
-- profiles, rep_log, daily_progress, daily_mission_awards, user_achievements,
-- wallets, wallet_ledger, user_items, user_equipped, boss_sessions, duels, duel_players
-- (policies already set in earlier migrations; re-affirm select-own here as safety)

drop policy if exists "profiles_select_own_safe" on public.profiles;
create policy "profiles_select_own_safe" on public.profiles
  for select to authenticated using (id = auth.uid());

-- ---------- 6. Audit query (run manually to verify) ----------
-- select table_name, rls_enabled, policy_count from public.rls_audit;
-- Every table should show rls_enabled = true and policy_count >= 1.

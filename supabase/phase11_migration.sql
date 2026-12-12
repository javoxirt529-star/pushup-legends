-- ============================================================
-- PUSHUP LEGENDS - Phase 11 migration (run after phase10_migration.sql)
-- (e) Shop + inventory + skeleton skins
-- Tables: shop_items, user_items, user_equipped (RLS)
-- RPC: purchase_item, equip_item, get_my_items
-- Seeds 10 skeleton skins.
-- Idempotent.
-- ============================================================

-- ---------- shop_items ----------
create table if not exists public.shop_items (
  id integer primary key,
  kind text not null check (kind in ('skeleton_skin','profile_frame','counter_style','sound')),
  name text not null,
  description text not null default '',
  rarity text not null check (rarity in ('Oddiy','Noyob','Epik','Afsonaviy')),
  price integer not null default 0 check (price >= 0),
  config jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0
);

-- ---------- user_items ----------
create table if not exists public.user_items (
  user_id uuid not null references public.profiles(id) on delete cascade,
  item_id integer not null references public.shop_items(id) on delete cascade,
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

-- ---------- user_equipped ----------
create table if not exists public.user_equipped (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  item_id integer not null references public.shop_items(id) on delete cascade,
  equipped_at timestamptz not null default now(),
  primary key (user_id, kind)
);

-- ---------- RLS ----------
alter table public.shop_items enable row level security;
alter table public.user_items enable row level security;
alter table public.user_equipped enable row level security;

drop policy if exists "shop_items_read" on public.shop_items;
create policy "shop_items_read" on public.shop_items
  for select to anon, authenticated using (true);

drop policy if exists "user_items_select_own" on public.user_items;
create policy "user_items_select_own" on public.user_items
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "user_equipped_select_own" on public.user_equipped;
create policy "user_equipped_select_own" on public.user_equipped
  for select to authenticated using (user_id = auth.uid());

revoke all on public.shop_items from anon, authenticated;
revoke all on public.user_items from anon, authenticated;
revoke all on public.user_equipped from anon, authenticated;
grant select on public.shop_items to authenticated;
grant select on public.user_items to authenticated;
grant select on public.user_equipped to authenticated;

-- ---------- purchase_item ----------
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
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_item from public.shop_items where id = p_item_id and active = true;
  if not found then raise exception 'no_item'; end if;
  if exists (select 1 from public.user_items where user_id = v_id and item_id = p_item_id) then
    raise exception 'already_owned';
  end if;
  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then
    insert into public.wallets (user_id) values (v_id) returning * into v_wallet;
  end if;
  if v_wallet.balance < v_item.price then raise exception 'insufficient'; end if;
  if v_item.price > 0 then
    update public.wallets set balance = balance - v_item.price where user_id = v_id;
    insert into public.wallet_ledger (user_id, delta, reason, ref_id)
    values (v_id, -v_item.price, 'shop', p_item_id::text);
  end if;
  insert into public.user_items (user_id, item_id) values (v_id, p_item_id);
  return jsonb_build_object('ok', true, 'balance', v_wallet.balance - v_item.price);
end;
$$;
grant execute on function public.purchase_item(integer) to authenticated;

-- ---------- equip_item ----------
create or replace function public.equip_item(p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_item public.shop_items%rowtype;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_item from public.shop_items where id = p_item_id;
  if not found then raise exception 'no_item'; end if;
  if not exists (select 1 from public.user_items where user_id = auth.uid() and item_id = p_item_id) then
    raise exception 'not_owned';
  end if;
  insert into public.user_equipped (user_id, kind, item_id)
  values (auth.uid(), v_item.kind, p_item_id)
  on conflict (user_id, kind) do update set item_id = excluded.item_id, equipped_at = now();
  return jsonb_build_object('ok', true, 'kind', v_item.kind);
end;
$$;
grant execute on function public.equip_item(integer) to authenticated;

-- ---------- get_my_items ----------
create or replace function public.get_my_items()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return jsonb_build_object(
    'owned', coalesce((select jsonb_agg(item_id) from public.user_items where user_id = auth.uid()), '[]'::jsonb),
    'equipped', coalesce((select jsonb_object_agg(kind, item_id) from public.user_equipped where user_id = auth.uid()), '{}'::jsonb)
  );
end;
$$;
grant execute on function public.get_my_items() to authenticated;

-- ---------- seed 10 skeleton skins ----------
insert into public.shop_items (id, kind, name, description, rarity, price, config, active, sort_order) values
  (1, 'skeleton_skin', 'OLOV RUHI', 'Standart olovli skelet. Sizning birinchi ruhi.', 'Oddiy', 0,
    '{"stroke":"#ff8a2b","strokeWidth":4,"glow":8,"glowColor":"rgba(255,138,43,0.7)","jointColor":"#ffb46b","jointRadius":5,"animation":"none"}'::jsonb, true, 1),
  (2, 'skeleton_skin', 'MUZ TILI', 'Muzliklardan kelgan sovuq nafas.', 'Noyob', 50,
    '{"stroke":"#38bdf8","strokeWidth":4,"glow":10,"glowColor":"rgba(56,189,248,0.7)","jointColor":"#bae6fd","jointRadius":5,"animation":"pulse"}'::jsonb, true, 2),
  (3, 'skeleton_skin', 'ZAHAR IGNASI', 'Zaharli botqoqdan olingan yashil olov.', 'Noyob', 60,
    '{"stroke":"#22c55e","strokeWidth":4,"glow":10,"glowColor":"rgba(34,197,94,0.7)","jointColor":"#86efac","jointRadius":5,"animation":"pulse"}'::jsonb, true, 3),
  (4, 'skeleton_skin', 'CHAQMOQ IZI', 'Osmon chaqmoqlaridan yasalgan iz.', 'Epik', 100,
    '{"stroke":"#3b82f6","strokeWidth":5,"glow":14,"glowColor":"rgba(59,130,246,0.8)","jointColor":"#93c5fd","jointRadius":6,"animation":"flow","gradient":["#3b82f6","#60a5fa","#dbeafe"]}'::jsonb, true, 4),
  (5, 'skeleton_skin', 'QON TOMCHISI', 'Jang maydonidan to''plangan qizil iz.', 'Epik', 120,
    '{"stroke":"#ef4444","strokeWidth":5,"glow":12,"glowColor":"rgba(239,68,68,0.8)","jointColor":"#fca5a5","jointRadius":6,"animation":"pulse"}'::jsonb, true, 5),
  (6, 'skeleton_skin', 'OLTIN YADRO', 'Shohlarga xos oltin yaltirash.', 'Afsonaviy', 200,
    '{"stroke":"#fbbf24","strokeWidth":5,"glow":14,"glowColor":"rgba(251,191,36,0.8)","jointColor":"#fde68a","jointRadius":6,"animation":"flow","gradient":["#f59e0b","#fbbf24","#fef3c7"]}'::jsonb, true, 6),
  (7, 'skeleton_skin', 'KOHIY BINAFSHA', 'Kosmik binafsha nurlardan to''qilgan.', 'Afsonaviy', 250,
    '{"stroke":"#a78bfa","strokeWidth":5,"glow":14,"glowColor":"rgba(167,139,250,0.8)","jointColor":"#ddd6fe","jointRadius":6,"animation":"flow","gradient":["#7c3aed","#a78bfa","#ede9fe"]}'::jsonb, true, 7),
  (8, 'skeleton_skin', 'NEON RUH', 'Shahar neonlaridan olingan yorqin ruh.', 'Epik', 150,
    '{"stroke":"#10b981","strokeWidth":4,"glow":16,"glowColor":"rgba(16,185,129,0.9)","jointColor":"#6ee7b7","jointRadius":5,"animation":"pulse"}'::jsonb, true, 8),
  (9, 'skeleton_skin', 'TUTUN SOYASI', 'Qorong''ulikdan yasalgan tutun skeleti.', 'Noyob', 80,
    '{"stroke":"#374151","strokeWidth":5,"glow":6,"glowColor":"rgba(55,65,81,0.9)","jointColor":"#6b7280","jointRadius":5,"animation":"none"}'::jsonb, true, 9),
  (10, 'skeleton_skin', 'KAMALAK AFSONA', 'Yetti rangli afsonaviy skelet. Eng noyob.', 'Afsonaviy', 300,
    '{"stroke":"#ffffff","strokeWidth":5,"glow":14,"glowColor":"rgba(255,255,255,0.6)","jointColor":"#ffffff","jointRadius":6,"animation":"flow","gradient":["#ef4444","#f59e0b","#fbbf24","#22c55e","#3b82f6","#a78bfa"]}'::jsonb, true, 10)
on conflict (id) do update set
  kind = excluded.kind,
  name = excluded.name,
  description = excluded.description,
  rarity = excluded.rarity,
  price = excluded.price,
  config = excluded.config,
  active = excluded.active,
  sort_order = excluded.sort_order;

-- grant default skin (id 1) to all existing users
insert into public.user_items (user_id, item_id)
select p.id, 1 from public.profiles p
where not exists (select 1 from public.user_items ui where ui.user_id = p.id and ui.item_id = 1)
on conflict (user_id, item_id) do nothing;

-- equip default skin for users who have nothing equipped
insert into public.user_equipped (user_id, kind, item_id)
select p.id, 'skeleton_skin', 1 from public.profiles p
where not exists (select 1 from public.user_equipped ue where ue.user_id = p.id and ue.kind = 'skeleton_skin')
on conflict (user_id, kind) do nothing;

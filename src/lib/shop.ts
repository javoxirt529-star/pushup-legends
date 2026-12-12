import { supabase } from './supabase';

export interface SkinConfig {
  stroke: string;
  strokeWidth: number;
  glow: number;
  glowColor: string;
  jointColor: string;
  jointRadius: number;
  gradient?: string[];
  animation?: 'pulse' | 'flow' | 'none';
}

export interface ShopItem {
  id: number;
  kind: string;
  name: string;
  description: string;
  rarity: string;
  price: number;
  config: SkinConfig;
  sort_order: number;
}

export interface MyItems {
  owned: number[];
  equipped: Record<string, number>;
}

export const DEFAULT_SKIN: SkinConfig = {
  stroke: '#ff8a2b',
  strokeWidth: 4,
  glow: 8,
  glowColor: 'rgba(255,138,43,0.7)',
  jointColor: '#ffb46b',
  jointRadius: 5,
  animation: 'none'
};

export const RARITY_COLORS: Record<string, string> = {
  Oddiy: '#a8988a',
  Noyob: '#38bdf8',
  Epik: '#a78bfa',
  Afsonaviy: '#fbbf24'
};

export async function fetchShopCatalog(): Promise<ShopItem[]> {
  const { data } = await supabase
    .from('shop_items')
    .select('*')
    .eq('active', true)
    .order('sort_order');
  return (data as ShopItem[] | null) ?? [];
}

export async function fetchMyItems(): Promise<MyItems> {
  const { data } = await supabase.rpc('get_my_items');
  if (!data) return { owned: [], equipped: {} };
  const d = data as { owned: number[]; equipped: Record<string, number> };
  return { owned: d.owned ?? [], equipped: d.equipped ?? {} };
}

export async function purchaseItem(id: number): Promise<{ ok: boolean; balance: number }> {
  const { data, error } = await supabase.rpc('purchase_item', { p_item_id: id });
  if (error || !data) {
    const msg = (error?.message || '').includes('insufficient')
      ? 'YADRO yetarli emas'
      : (error?.message || '').includes('already_owned')
      ? 'Allaqachon sizniki'
      : "Sotib olish amalga oshmadi";
    throw new Error(msg);
  }
  const d = data as { ok: boolean; balance: number };
  return { ok: d.ok, balance: d.balance };
}

export async function equipItem(id: number): Promise<void> {
  const { error } = await supabase.rpc('equip_item', { p_item_id: id });
  if (error) throw new Error('Kiyish amalga oshmadi');
}

/** Returns the equipped skeleton_skin config, or default. */
export async function fetchEquippedSkin(catalog?: ShopItem[], my?: MyItems): Promise<SkinConfig> {
  let cat = catalog;
  let items = my;
  if (!cat) cat = await fetchShopCatalog();
  if (!items) items = await fetchMyItems();
  const equippedId = items.equipped['skeleton_skin'];
  const item = cat.find((s) => s.id === equippedId && s.kind === 'skeleton_skin');
  return item?.config ?? DEFAULT_SKIN;
}

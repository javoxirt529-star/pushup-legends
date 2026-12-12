import { supabase } from './supabase';

export interface Wallet {
  user_id: string;
  balance: number;
  total_earned: number;
}

export interface LedgerEntry {
  id: number;
  delta: number;
  reason: 'boss' | 'duel' | 'shop' | 'admin';
  ref_id: string | null;
  created_at: string;
}

export async function fetchWallet(uid: string): Promise<Wallet | null> {
  const { data } = await supabase
    .from('wallets')
    .select('*')
    .eq('user_id', uid)
    .maybeSingle();
  return (data as Wallet | null) ?? null;
}

export async function fetchLedger(uid: string, limit = 20): Promise<LedgerEntry[]> {
  const { data } = await supabase
    .from('wallet_ledger')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(limit);
  return (data as LedgerEntry[] | null) ?? [];
}

export const REASON_LABELS: Record<LedgerEntry['reason'], string> = {
  boss: 'Boss g\'alabasi',
  duel: 'Duel g\'alabasi',
  shop: 'Do\'kon',
  admin: 'Admin'
};

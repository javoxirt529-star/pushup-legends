import { supabase } from './supabase';

const BASE = import.meta.env.VITE_SUPABASE_URL;

async function getToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? '';
}

export interface AdminUser {
  id: string;
  full_name: string;
  username: string;
  xp: number;
  pushups: number;
  is_admin: boolean;
  banned: boolean;
  anomaly_flags: number;
  created_at: string;
  last_active_date: string | null;
}

export interface DashboardStats {
  total_users: number;
  active_today: number;
  total_reps: number;
  flagged: AdminUser[];
}

interface FnResult {
  ok: boolean;
  data: Record<string, unknown>;
}

async function callFn(
  name: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<FnResult> {
  const t = await getToken();
  const opts: RequestInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${t}`
    }
  };
  let url = `${BASE}/functions/v1/${name}`;
  if (method === 'GET' && body) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(body)) {
      if (v !== undefined && v !== null) params.set(k, String(v));
    }
    url += `?${params.toString()}`;
  } else if (body) {
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const data: Record<string, unknown> = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export async function adminDashboard(): Promise<DashboardStats> {
  const { ok, data } = await callFn('admin-dashboard', 'GET');
  if (!ok) throw new Error((data.error as string) || 'Xatolik');
  return {
    total_users: Number(data.total_users ?? 0),
    active_today: Number(data.active_today ?? 0),
    total_reps: Number(data.total_reps ?? 0),
    flagged: (data.flagged as AdminUser[]) ?? []
  };
}

export async function adminListUsers(
  q: string,
  page: number
): Promise<{ users: AdminUser[]; total: number }> {
  const { ok, data } = await callFn('admin-list-users', 'GET', { q, page });
  if (!ok) throw new Error((data.error as string) || 'Xatolik');
  return {
    users: (data.users as AdminUser[]) ?? [],
    total: Number(data.total ?? 0)
  };
}

export async function adminUpdateUser(payload: {
  id: string;
  xp?: number;
  pushups?: number;
  full_name?: string;
  username?: string;
  banned?: boolean;
}): Promise<void> {
  const { ok, data } = await callFn('admin-update-user', 'POST', payload);
  if (!ok) throw new Error((data.error as string) || 'Yangilash amalga oshmadi');
}

export async function adminBan(id: string, banned: boolean): Promise<void> {
  const { ok, data } = await callFn('admin-ban', 'POST', { id, banned });
  if (!ok) throw new Error((data.error as string) || 'Amalga oshmadi');
}

export async function adminDeleteUser(id: string): Promise<void> {
  const { ok, data } = await callFn('admin-delete-user', 'POST', { id });
  if (!ok) throw new Error((data.error as string) || "O'chirish amalga oshmadi");
}

export async function adminResetProgress(id: string): Promise<void> {
  const { ok, data } = await callFn('admin-reset-progress', 'POST', { id });
  if (!ok) throw new Error((data.error as string) || 'Reset amalga oshmadi');
}

// ---------- SQL RPC admin functions (phase 12) ----------

export async function adminAdjustCurrency(
  userId: string,
  mode: 'add' | 'subtract' | 'set',
  amount: number,
  note: string
): Promise<number> {
  const { data, error } = await supabase.rpc('admin_adjust_currency', {
    p_user_id: userId,
    p_mode: mode,
    p_amount: amount,
    p_note: note
  });
  if (error) throw new Error((error.message || '').includes('not_admin') ? 'Admin emas' : 'Amalga oshmadi');
  const d = data as { ok: boolean; balance: number };
  return d.balance;
}

export async function adminGrantItem(userId: string, itemId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_grant_item', { p_user_id: userId, p_item_id: itemId });
  if (error) throw new Error((error.message || '').includes('not_admin') ? 'Admin emas' : 'Berish amalga oshmadi');
}

export async function adminRevokeItem(userId: string, itemId: number): Promise<void> {
  const { error } = await supabase.rpc('admin_revoke_item', { p_user_id: userId, p_item_id: itemId });
  if (error) throw new Error((error.message || '').includes('not_admin') ? 'Admin emas' : 'Olib tashlash amalga oshmadi');
}

export interface AdminLogEntry {
  id: number;
  admin_id: string;
  action: string;
  target_user_id: string | null;
  target_item_id: number | null;
  details: string | null;
  created_at: string;
}

export async function fetchAdminLog(): Promise<AdminLogEntry[]> {
  const { data, error } = await supabase.rpc('get_admin_log');
  if (error) return [];
  return (data as AdminLogEntry[]) ?? [];
}

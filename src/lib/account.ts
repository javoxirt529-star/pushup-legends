import { supabase } from './supabase';

const BASE = import.meta.env.VITE_SUPABASE_URL;

/** Delete own account via Edge Function (two-step username confirm). */
export async function deleteOwnAccount(usernameConfirm: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token ?? '';
  if (!token) throw new Error('Auth kerak');

  const res = await fetch(`${BASE}/functions/v1/delete-account`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ username: usernameConfirm.trim().toLowerCase() })
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new Error(body.error || "Hisobni o'chirish amalga oshmadi");
  }

  // sign out locally
  await supabase.auth.signOut();
}

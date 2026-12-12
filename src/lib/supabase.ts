import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

const urlOk = isValidHttpUrl(url);
const keyOk = typeof anonKey === 'string' && anonKey.length > 20;

export const configured: boolean = urlOk && keyOk;

// A safe placeholder so createClient never throws; real usage is guarded by `configured`.
const safeUrl = urlOk ? (url as string) : 'https://placeholder.supabase.co';
const safeKey = keyOk ? (anonKey as string) : 'placeholder-anon-key-placeholder';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce'
  },
  realtime: {
    params: {
      eventsPerSecond: 5
    }
  }
});

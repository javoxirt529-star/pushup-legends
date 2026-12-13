import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsOptions, corsResponse } from '../_shared/cors.ts';

// Self-account deletion. Verifies the caller's JWT, requires a username
// confirmation match (two-step), then deletes the auth user (profile cascades).
// Only the user themselves can delete their own account.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  if (req.method !== 'POST') return corsResponse(req, { error: 'Method noto\'g\'ri' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return corsResponse(req, { error: 'Server xatosi' }, 500);

  try {
    const authHeader = req.headers.get('Authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return corsResponse(req, { error: 'Auth kerak' }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    // verify caller
    const { data: { user }, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !user) return corsResponse(req, { error: 'Auth kerak' }, 401);

    // two-step: username confirmation must match
    const body = await req.json();
    const confirmUsername = String(body?.username ?? '').trim().toLowerCase();
    if (!confirmUsername) {
      return corsResponse(req, { error: 'Username ni tasdiqlang' }, 400);
    }

    const { data: profile } = await admin
      .from('profiles')
      .select('username')
      .eq('id', user.id)
      .maybeSingle();

    if (!profile || profile.username !== confirmUsername) {
      return corsResponse(req, { error: 'Username mos kelmadi' }, 400);
    }

    // delete auth user -> cascades to profiles, rep_log, wallets, etc.
    const { error: delErr } = await admin.auth.admin.deleteUser(user.id);
    if (delErr) return corsResponse(req, { error: 'O\'chirish amalga oshmadi' }, 500);

    return corsResponse(req, { ok: true });
  } catch {
    return corsResponse(req, { error: 'Server xatosi' }, 500);
  }
});

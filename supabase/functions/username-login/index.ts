import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsOptions, corsResponse } from '../_shared/cors.ts';

// Username + password login.
// Validates input, finds profile id by username (service-role), gets email via
// auth.admin.getUserById, signs in with an anon client, returns access+refresh tokens.
// Every failure returns the SAME generic 401 - no user enumeration.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  if (req.method !== 'POST') return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !serviceKey || !anonKey) {
    return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
  }

  try {
    const body = await req.json();
    const username: unknown = body?.username;
    const password: unknown = body?.password;

    if (typeof username !== 'string' || typeof password !== 'string' || password.length < 1) {
      return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
    }
    const norm = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,16}$/.test(norm)) {
      return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: profile, error: pErr } = await admin
      .from('profiles')
      .select('id')
      .eq('username', norm)
      .maybeSingle();

    if (pErr || !profile) {
      return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
    }

    const { data: userData, error: uErr } = await admin.auth.admin.getUserById(profile.id);
    if (uErr || !userData?.user?.email) {
      return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
    }

    const anon = createClient(url, anonKey);
    const { data: signIn, error: sErr } = await anon.auth.signInWithPassword({
      email: userData.user.email,
      password
    });

    if (sErr || !signIn.session) {
      return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
    }

    return corsResponse(req, {
      access_token: signIn.session.access_token,
      refresh_token: signIn.session.refresh_token,
      expires_in: signIn.session.expires_in
    });
  } catch {
    return corsResponse(req, { error: "Login yoki parol noto'g'ri" }, 401);
  }
});

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export interface AdminContext {
  userId: string;
  client: SupabaseClient;
}

// Verifies the caller's JWT and is_admin server-side with the service-role key.
// Never trusts the client. Returns null on any failure.
export async function getAdminUser(req: Request): Promise<AdminContext | null> {
  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) {
    console.error('ADMIN_DEBUG: no token');
    return null;
  }

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    console.error('ADMIN_DEBUG: missing env', { hasUrl: !!url, hasKey: !!serviceKey });
    return null;
  }

  const client = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) {
    console.error('ADMIN_DEBUG: getUser failed', error?.message);
    return null;
  }

  const { data: profile, error: pErr } = await client
    .from('profiles')
    .select('is_admin, banned')
    .eq('id', data.user.id)
    .maybeSingle();

  if (pErr) console.error('ADMIN_DEBUG: profile error', pErr.message);
  if (!profile || !profile.is_admin || profile.banned) {
    console.error('ADMIN_DEBUG: not admin', { uid: data.user.id, profile });
    return null;
  }

    return { userId: data.user.id, client };
}

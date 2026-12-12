import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: ban / unban a user
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  const ctx = await getAdminUser(req);
  if (!ctx) return corsResponse(req, { error: "Ruxsat yo'q" }, 403);
  if (req.method !== 'POST') return corsResponse(req, { error: "Method noto'g'ri" }, 405);

  try {
    const body = await req.json();
    const id: unknown = body?.id;
    const banned: unknown = body?.banned;
    if (typeof id !== 'string' || typeof banned !== 'boolean') {
      return corsResponse(req, { error: 'id va banned kerak' }, 400);
    }
    if (id === ctx.userId) {
      return corsResponse(req, { error: "O'zingizni ban qila olmaysiz" }, 400);
    }
    const { error } = await ctx.client
      .from('profiles')
      .update({ banned })
      .eq('id', id);
    if (error) return corsResponse(req, { error: 'Amalga oshmadi' }, 500);
    return corsResponse(req, { ok: true, banned });
  } catch {
    return corsResponse(req, { error: 'Server xatosi' }, 500);
  }
});

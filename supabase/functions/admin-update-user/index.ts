import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: edit user xp / pushups / full_name / username / banned
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  const ctx = await getAdminUser(req);
  if (!ctx) return corsResponse(req, { error: "Ruxsat yo'q" }, 403);
  if (req.method !== 'POST') return corsResponse(req, { error: "Method noto'g'ri" }, 405);

  try {
    const body = await req.json();
    const id: unknown = body?.id;
    if (typeof id !== 'string') return corsResponse(req, { error: 'ID kerak' }, 400);
    if (id === ctx.userId) {
      return corsResponse(req, { error: "O'z accountingizni o'zgartira olmaysiz" }, 400);
    }

    const update: Record<string, unknown> = {};
    if (typeof body.xp === 'number' && Number.isFinite(body.xp)) {
      update.xp = Math.max(0, Math.floor(body.xp));
    }
    if (typeof body.pushups === 'number' && Number.isFinite(body.pushups)) {
      update.pushups = Math.max(0, Math.floor(body.pushups));
    }
    if (typeof body.full_name === 'string') {
      const fn = body.full_name.trim();
      if (fn.length >= 2 && fn.length <= 60) update.full_name = fn;
    }
    if (typeof body.username === 'string') {
      const un = body.username.trim().toLowerCase();
      if (/^[a-z0-9_]{3,16}$/.test(un)) update.username = un;
    }
    if (typeof body.banned === 'boolean') update.banned = body.banned;

    if (Object.keys(update).length === 0) {
      return corsResponse(req, { error: "Hech narsa o'zgartirilmadi" }, 400);
    }

    const { error } = await ctx.client.from('profiles').update(update).eq('id', id);
    if (error) {
      if (error.code === '23505') return corsResponse(req, { error: 'Bu username band' }, 409);
      return corsResponse(req, { error: 'Yangilash amalga oshmadi' }, 500);
    }
    return corsResponse(req, { ok: true });
  } catch {
    return corsResponse(req, { error: 'Server xatosi' }, 500);
  }
});

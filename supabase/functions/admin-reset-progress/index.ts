import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: reset a user's progress (xp, pushups, completed, streaks, anomaly)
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
      return corsResponse(req, { error: "O'z progressingizni o'chira olmaysiz" }, 400);
    }
    const { error } = await ctx.client.from('profiles').update({
      xp: 0,
      pushups: 0,
      completed: '{}',
      streak: 0,
      best_streak: 0,
      anomaly_flags: 0
    }).eq('id', id);
    if (error) return corsResponse(req, { error: 'Reset amalga oshmadi' }, 500);
    return corsResponse(req, { ok: true });
  } catch {
    return corsResponse(req, { error: 'Server xatosi' }, 500);
  }
});

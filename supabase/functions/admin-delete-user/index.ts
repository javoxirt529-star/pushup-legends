import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: delete a user (auth + profile cascade)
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
      return corsResponse(req, { error: "O'zingizni o'chira olmaysiz" }, 400);
    }
    const { error } = await ctx.client.auth.admin.deleteUser(id);
    if (error) return corsResponse(req, { error: "O'chirish amalga oshmadi" }, 500);
    return corsResponse(req, { ok: true });
  } catch {
    return corsResponse(req, { error: 'Server xatosi' }, 500);
  }
});

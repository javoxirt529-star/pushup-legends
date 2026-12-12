import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: dashboard stats (users, active today, total reps, flagged accounts)
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  const ctx = await getAdminUser(req);
  if (!ctx) return corsResponse(req, { error: "Ruxsat yo'q" }, 403);

  const today = new Date().toISOString().slice(0, 10);

  const [usersP, activeP, flaggedP, allP] = await Promise.all([
    ctx.client.from('profiles').select('*', { count: 'exact', head: true }),
    ctx.client.from('profiles').select('*', { count: 'exact', head: true }).gte('last_active_date', today),
    ctx.client
      .from('profiles')
      .select('id, username, full_name, anomaly_flags, xp')
      .gt('anomaly_flags', 0)
      .order('anomaly_flags', { ascending: false })
      .limit(50),
    ctx.client.from('profiles').select('pushups')
  ]);

  const totalReps = (allP.data || []).reduce((sum, p) => sum + (p.pushups || 0), 0);

  return corsResponse(req, {
    total_users: usersP.count ?? 0,
    active_today: activeP.count ?? 0,
    total_reps: totalReps,
    flagged: flaggedP.data ?? []
  });
});

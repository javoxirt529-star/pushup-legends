import { corsOptions, corsResponse } from '../_shared/cors.ts';
import { getAdminUser } from '../_shared/admin.ts';

// Admin: searchable user list (paginated)
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return corsOptions(req);
  const ctx = await getAdminUser(req);
  if (!ctx) return corsResponse(req, { error: "Ruxsat yo'q" }, 403);

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').trim();
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const perPage = 50;
  const from = (page - 1) * perPage;
  const to = from + perPage - 1;

  let query = ctx.client
    .from('profiles')
    .select(
      'id, full_name, username, xp, pushups, is_admin, banned, anomaly_flags, created_at, last_active_date',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false });

  if (q) {
    query = query.or(`username.ilike.%${q}%,full_name.ilike.%${q}%`);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) return corsResponse(req, { error: 'Server xatosi' }, 500);

  return corsResponse(req, { users: data ?? [], total: count ?? 0, page, perPage });
});

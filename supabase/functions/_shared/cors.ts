// Shared CORS helper - limits origins to production URL + localhost
const SITE_URL = (Deno.env.get('SITE_URL') || '').replace(/\/$/, '');
const EXTRA_ORIGINS = (Deno.env.get('EXTRA_ORIGINS') || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const ALLOWED_ORIGINS: string[] = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
  ...(SITE_URL ? [SITE_URL] : []),
  ...EXTRA_ORIGINS
];

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : '';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin'
  };
}

export function corsOptions(req: Request): Response {
  return new Response('ok', { status: 200, headers: corsHeaders(req) });
}

export function corsResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) }
  });
}

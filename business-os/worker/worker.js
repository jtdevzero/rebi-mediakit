const ORIGIN = 'https://jtdevzero.github.io';
const MAX_BYTES = 2_000_000;
const SESSION_SECONDS = 12 * 60 * 60;
const RATE_WINDOW = 15 * 60;
const MAX_ATTEMPTS = 5;

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
});

async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2, '0')).join('');
}

function originHeaders(request) {
  return request.headers.get('Origin') === ORIGIN ? {
    'access-control-allow-origin': ORIGIN,
    'access-control-allow-methods': 'GET,PUT,POST,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type',
    'vary': 'Origin'
  } : {};
}

function secureEqual(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

async function authorized(request, env) {
  const bearer = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization') || '');
  if (!bearer) return false;
  const tokenHash = await digest(bearer[1]);
  const session = await env.DB.prepare('SELECT expires_at FROM sessions WHERE token_hash = ?').bind(tokenHash).first();
  return Boolean(session && session.expires_at > Math.floor(Date.now() / 1000));
}

async function login(request, env) {
  if (!env.ACCESS_PIN || !env.RATE_SALT) return json({ error: 'Szerverkonfiguráció hiányzik' }, 503);
  const now = Math.floor(Date.now() / 1000);
  const ipHash = await digest((request.headers.get('CF-Connecting-IP') || 'unknown') + ':' + env.RATE_SALT);
  const entry = await env.DB.prepare('SELECT attempts,window_start FROM login_attempts WHERE ip_hash=?').bind(ipHash).first();
  const recent = entry && now - entry.window_start < RATE_WINDOW;
  if (recent && entry.attempts >= MAX_ATTEMPTS) return json({ error: 'Túl sok próbálkozás. Próbáld újra 15 perc múlva.' }, 429);
  let data;
  try { data = await request.json(); } catch { return json({ error: 'Érvénytelen kérés' }, 400); }
  const correct = typeof data.pin === 'string' && secureEqual(data.pin, env.ACCESS_PIN);
  if (!correct) {
    const attempts = recent ? entry.attempts + 1 : 1;
    const start = recent ? entry.window_start : now;
    await env.DB.prepare('INSERT INTO login_attempts(ip_hash,attempts,window_start) VALUES(?,?,?) ON CONFLICT(ip_hash) DO UPDATE SET attempts=excluded.attempts,window_start=excluded.window_start').bind(ipHash, attempts, start).run();
    return json({ error: 'Hibás belépési PIN' }, 401);
  }
  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash=?').bind(ipHash).run();
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO sessions(token_hash,expires_at) VALUES(?,?)').bind(await digest(token), now + SESSION_SECONDS).run();
  return json({ token, expiresAt: now + SESSION_SECONDS });
}

async function workspace(request, env) {
  if (!await authorized(request, env)) return json({ error: 'Belépés szükséges' }, 401);
  const row = await env.DB.prepare("SELECT payload,revision,updated_at FROM workspaces WHERE id='rebi'").first();
  if (request.method === 'GET') return json(row ? { data: JSON.parse(row.payload), revision: row.revision, updatedAt: row.updated_at } : { data: null, revision: 0 });
  if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return json({ error: 'Túl nagy adatállomány' }, 413);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Hibás JSON' }, 400); }
  if (!body || !Number.isInteger(body.revision) || !body.data || !Array.isArray(body.data.brands) || !Array.isArray(body.data.contacts) || !Array.isArray(body.data.deals)) return json({ error: 'Érvénytelen CRM-adat' }, 400);
  const payload = JSON.stringify(body.data);
  if (new TextEncoder().encode(payload).length > MAX_BYTES) return json({ error: 'Túl nagy adatállomány' }, 413);
  if (!row && body.revision === 0) {
    const inserted = await env.DB.prepare("INSERT OR IGNORE INTO workspaces(id,payload,revision) VALUES('rebi',?,1)").bind(payload).run();
    if (inserted.meta.changes === 1) return json({ revision: 1 });
  } else if (row && body.revision === row.revision) {
    const updated = await env.DB.prepare("UPDATE workspaces SET payload=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id='rebi' AND revision=?").bind(payload,row.revision).run();
    if (updated.meta.changes === 1) return json({ revision: row.revision + 1 });
  }
  return json({ error: 'Az adatok egy másik eszközön megváltoztak. Frissíts és egyeztesd a módosításokat.' }, 409);
}

export default {
  async fetch(request, env) {
    const headers = originHeaders(request);
    const origin = request.headers.get('Origin');
    if (origin && origin !== ORIGIN) return json({ error: 'Tiltott eredet' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const path = new URL(request.url).pathname;
    try {
      let response;
      if (path === '/api/health' && request.method === 'GET') response = json({ ok: true });
      else if (path === '/api/login' && request.method === 'POST') response = await login(request, env);
      else if (path === '/api/workspace' && ['GET', 'PUT'].includes(request.method)) response = await workspace(request, env);
      else response = json({ error: 'Nem található' }, 404);
      const combined = new Headers(response.headers);
      for (const [k,v] of Object.entries(headers)) combined.set(k,v);
      combined.set('x-content-type-options', 'nosniff');
      return new Response(response.body, { status: response.status, headers: combined });
    } catch (error) {
      console.error('REBI API failure',error);
      return json({ error: 'Szerverhiba' }, 500, headers);
    }
  }
};

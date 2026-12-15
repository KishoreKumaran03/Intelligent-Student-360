import { createServer } from 'node:http';
import { db } from './db.js';
import { createAuth } from './auth.js';
import { randomUUID } from 'node:crypto';
import { canSeeActivity, checkStateWrite } from './rules.js';
import { generateAnswer, modelStatus } from './ai/model.js';
import { searchKnowledge } from './ai/knowledge/retrieval.js';

const port = Number(process.env.AI_PORT || process.env.PORT) || 4000;
const host = process.env.AI_HOST || '127.0.0.1';
const maxBody = 10 * 1024 * 1024; // 10 MB: spreadsheet imports and attached evidence
const auth = createAuth(() => db.db());

const ADMIN = ['HOD', 'Office'];
const STAFF = ['HOD', 'Office', 'Tutor', 'Faculty'];
const RECORD_ROUTES = { students: 'students', faculty: 'faculty', cases: 'cases', meetings: 'meetings', requests: 'requests', opportunities: 'opportunities' };

const headers = {
  'content-type': 'application/json; charset=utf-8',
  'access-control-allow-origin': process.env.CORS_ORIGIN || '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff'
};
const send = (res, status, data) => { res.writeHead(status, headers); res.end(JSON.stringify(data)); };
const fail = (message, status = 400, code) => Object.assign(new Error(message), { status, code });

async function parseBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > maxBody) throw fail('Payload too large.', 413);
  }
  if (!body) return {};
  try { return JSON.parse(body); } catch { throw fail('The request body is not valid JSON.'); }
}

/* Simple per-address limiter for sign-in, sign-up and chat. */
const hits = new Map();
function limit(req, bucket, max, windowMs = 60_000) {
  const key = `${bucket}:${req.socket.remoteAddress}`;
  const nowMs = Date.now();
  const recent = (hits.get(key) || []).filter(at => nowMs - at < windowMs);
  if (recent.length >= max) throw fail('Too many attempts. Wait a minute and try again.', 429, 'RATE_LIMITED');
  recent.push(nowMs);
  hits.set(key, recent);
}

async function requireUser(req, roles) {
  const user = await auth.authenticate(req);
  if (!user) throw fail('Sign in to continue.', 401, 'UNAUTHENTICATED');
  if (roles && !roles.includes(user.role)) throw fail(`This action needs one of these roles: ${roles.join(', ')}.`, 403, 'FORBIDDEN');
  return user;
}

/* ---------------- live event stream ----------------
 * Every open portal keeps one GET /api/events connection (Server-Sent Events). When anything is
 * stored, each connection gets a small "change" message and the browser pulls the change at once,
 * so nobody waits for the next poll. Activity entries and presence changes travel the same way.
 */
const streams = new Set();
function emit(type, data, visibleTo = () => true) {
  const message = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const stream of streams) {
    if (!visibleTo(stream.user)) continue;
    try { stream.res.write(message); } catch { streams.delete(stream); }
  }
}
db.onChange(event => emit('change', event));
setInterval(() => { for (const stream of streams) { try { stream.res.write(': keep-alive\n\n'); } catch { streams.delete(stream); } } }, 25_000).unref();

/* Presence lives in memory: it only describes the last 45 seconds, so it does not need the database. */
const PRESENCE_MS = 45_000;
const presence = new Map();
function onlineNow(viewer) {
  const cutoff = Date.now() - PRESENCE_MS;
  const people = new Map();
  for (const [key, entry] of presence) {
    if (entry.at < cutoff) { presence.delete(key); continue; }
    const seen = people.get(entry.id);
    if (!seen || seen.at < entry.at) people.set(entry.id, entry);
  }
  const order = { HOD: 0, Office: 1, Tutor: 2, Faculty: 3, Student: 4 };
  // Students see who is online but not which page staff are working on.
  return [...people.values()]
    .sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.name.localeCompare(b.name))
    .map(({ at, ...entry }) => (viewer.role === 'Student' && entry.id !== viewer.id ? { ...entry, page: '' } : entry));
}

const server = createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end(); }
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname;
  const method = req.method;

  try {
    /* ---------------- public ---------------- */
    if (method === 'GET' && (path === '/api/health' || path === '/api/system/status')) {
      let database = { connected: db.connected, error: db.connected ? null : db.lastError };
      if (!db.connected) {
        const ok = await db.init();
        database = { connected: ok, error: ok ? null : db.lastError };
      }
      const counts = database.connected ? await db.counts().catch(() => null) : null;
      return send(res, database.connected ? 200 : 503, { status: database.connected ? 'online' : 'degraded', name: 'Intelligent Student 360', timestamp: new Date().toISOString(), database, counts, ai: await modelStatus() });
    }
    if (method === 'GET' && path === '/api/ai/status') return send(res, 200, await modelStatus());

    /* ---------------- accounts ---------------- */
    if (method === 'POST' && path === '/api/auth/signup') { limit(req, 'auth', 10); return send(res, 201, await auth.signUp(await parseBody(req))); }
    if (method === 'POST' && path === '/api/auth/signin') { limit(req, 'auth', 10); return send(res, 200, await auth.signIn(await parseBody(req))); }
    if (method === 'GET' && path === '/api/auth/me') { const user = await requireUser(req); const { sessionId, ...rest } = user; return send(res, 200, { user: rest }); }
    if (method === 'POST' && path === '/api/auth/signout') { const user = await auth.authenticate(req); await auth.signOut(user); return send(res, 200, { ok: true }); }
    if (method === 'POST' && path === '/api/auth/password') { const user = await requireUser(req); return send(res, 200, await auth.changePassword(user, await parseBody(req))); }
    if (method === 'GET' && path === '/api/auth/accounts') { const user = await requireUser(req, ADMIN); return send(res, 200, await auth.listAccounts(user)); }
    if (method === 'POST' && path === '/api/auth/accounts') { const user = await requireUser(req, ['HOD']); return send(res, 201, await auth.createAccount(user, await parseBody(req))); }

    /* ---------------- presence: who is signed in right now ---------------- */
    if (method === 'POST' && path === '/api/presence') {
      const user = await requireUser(req);
      const { page } = await parseBody(req);
      const known = presence.get(user.sessionId);
      const entry = { id: user.id, name: user.name, role: user.role, initials: user.initials, page: String(page || '').slice(0, 80), at: Date.now() };
      presence.set(user.sessionId, entry);
      if (!known || known.page !== entry.page) emit('presence', { id: user.id });
      return send(res, 200, onlineNow(user));
    }
    if (method === 'POST' && path === '/api/presence/leave') {
      // Sent with navigator.sendBeacon, which cannot set headers, so the token travels in the body.
      const { token } = await parseBody(req);
      const user = token ? await auth.authenticate({ headers: { authorization: `Bearer ${token}` } }) : null;
      if (user && presence.delete(user.sessionId)) emit('presence', { id: user.id });
      return send(res, 200, { ok: true });
    }

    /* ---------------- shared workspace state ---------------- */
    if (method === 'GET' && path === '/api/state') { await requireUser(req); return send(res, 200, await db.getStateSnapshot()); }
    if (method === 'GET' && path === '/api/sync') { await requireUser(req); return send(res, 200, await db.changesSince(url.searchParams.get('since'))); }
    if (method === 'PUT' && path.startsWith('/api/state/')) {
      const user = await requireUser(req);
      const key = decodeURIComponent(path.slice('/api/state/'.length));
      const guard = (before, after) => checkStateWrite({ key, user, before, after, lookup: name => db.getState(name) });
      const { activity = [], seq, ...result } = await db.putState(key, await parseBody(req), user.id, guard);
      if (seq) emit('change', { seq, keys: [key], by: user.id });
      if (activity.length) {
        const entries = activity.map(entry => ({ id: randomUUID(), at: new Date().toISOString(), userId: user.id, name: user.name, role: user.role, initials: user.initials, ...entry }));
        await db.addActivity(entries).catch(error => console.error('Could not store activity:', error.message));
        for (const entry of entries) emit('activity', entry, viewer => canSeeActivity(entry, viewer));
      }
      return send(res, 200, result);
    }
    if (method === 'GET' && path === '/api/activity') {
      const user = await requireUser(req);
      const entries = await db.listActivity(Number(url.searchParams.get('limit')) || 60);
      return send(res, 200, entries.filter(entry => canSeeActivity(entry, user)));
    }
    if (method === 'GET' && path === '/api/events') {
      const user = await requireUser(req);
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no', 'access-control-allow-origin': headers['access-control-allow-origin'] });
      res.write(`event: hello\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
      const stream = { res, user };
      streams.add(stream);
      req.on('close', () => streams.delete(stream));
      return undefined;
    }

    /* ---------------- records ---------------- */
    if (method === 'GET' && path === '/api/data/all') { const user = await requireUser(req); return send(res, 200, await db.getAll(user)); }
    if (method === 'POST' && path === '/api/data/reset') { await requireUser(req, ADMIN); return send(res, 200, await db.clearAll()); }
    if (method === 'POST' && path === '/api/data/seed') {
      await requireUser(req, ADMIN);
      const body = await parseBody(req);
      if (Array.isArray(body.students) && body.students.length) return send(res, 200, await db.loadDataset(body));
      return send(res, 200, await db.seedInitialSampleData());
    }
    if (method === 'GET' && (path === '/api/attendance' || path === '/api/assessments')) {
      const user = await requireUser(req);
      // Students can read only their own rows.
      const studentId = user.role === 'Student' ? String(user.institutionId || '').toUpperCase() : String(url.searchParams.get('studentId') || '').toUpperCase();
      if (user.role === 'Student' && !studentId) return send(res, 200, []);
      return send(res, 200, await db.list(path.slice(5), studentId ? { studentId } : {}));
    }
    if (method === 'GET' && (path === '/api/alumni' || path === '/api/applications' || path === '/api/resources' || path === '/api/imports')) {
      const user = await requireUser(req);
      const own = user.role === 'Student' && path === '/api/applications' ? { studentId: String(user.institutionId || '').toUpperCase() } : {};
      return send(res, 200, await db.list(path.slice(5), own));
    }
    const recordMatch = /^\/api\/(students|faculty|cases|meetings|requests|opportunities)(?:\/([^/]+))?$/.exec(path);
    if (recordMatch) {
      const collection = RECORD_ROUTES[recordMatch[1]];
      const id = recordMatch[2] ? decodeURIComponent(recordMatch[2]) : null;
      const directory = collection === 'students' || collection === 'faculty' || collection === 'opportunities';
      if (method === 'GET' && !id) { await requireUser(req); return send(res, 200, await db.list(collection)); }
      if (method === 'POST' && !id) { const user = await requireUser(req, directory ? STAFF : undefined); return send(res, 201, await db.upsert(collection, await parseBody(req), user.id)); }
      if (method === 'DELETE' && id) { await requireUser(req, directory ? ADMIN : STAFF); return send(res, 200, { success: await db.remove(collection, id), id }); }
    }
    if (method === 'POST' && path === '/api/import') {
      const user = await requireUser(req, STAFF);
      const { dataset, records } = await parseBody(req);
      if (!dataset || !Array.isArray(records)) throw fail('dataset and records array are required.');
      const result = await db.importBatch(dataset, records, user.id);
      return send(res, 200, { success: true, result });
    }

    /* ---------------- AI ---------------- */
    if (method === 'GET' && path === '/api/ai/config') { await requireUser(req); return send(res, 200, db.getAiConfig()); }
    if (method === 'POST' && path === '/api/ai/config') {
      await requireUser(req, ADMIN);
      const updated = await db.updateAiConfig(await parseBody(req));
      return send(res, 200, { config: updated, status: await modelStatus() });
    }
    if (method === 'POST' && path === '/api/ai/chat') {
      await requireUser(req);
      limit(req, 'chat', 20);
      const input = await parseBody(req);
      if (typeof input.message !== 'string' || !input.message.trim() || input.message.length > 3000) throw fail('Please enter a message up to 3,000 characters.');
      const history = Array.isArray(input.history) ? input.history.slice(-8) : [];
      const sources = await searchKnowledge(input.message);
      const answer = await generateAnswer({ message: input.message.trim(), history, passages: sources });
      return send(res, 200, { answer, sources: sources.map(({ title }) => ({ title })), grounded: sources.length > 0 });
    }

    return send(res, 404, { error: 'Endpoint not found.' });
  } catch (error) {
    const code = error.code || 'SERVER_ERROR';
    const status = error.status || (code === 'MODEL_NOT_CONFIGURED' ? 428 : code === 'MODEL_UNAVAILABLE' ? 503 : 500);
    if (status >= 500) console.error(`${method} ${path} failed:`, error.message);
    return send(res, status, { error: status >= 500 && code === 'SERVER_ERROR' ? 'Server error occurred.' : error.message, code });
  }
});

const connected = await db.init();
console.log(connected ? 'Connected to MongoDB.' : `MongoDB is not reachable (${db.lastError}). The API will return 503 until it is; the browser keeps working offline.`);
if (connected && process.env.SEED_SAMPLE_ON_EMPTY === 'true') {
  const { students } = await db.counts();
  if (!students) {
    try {
      const result = await db.seedInitialSampleData();
      console.log(`Database was empty: loaded the sample data workbook (${result.count} students).`);
    } catch (error) {
      console.error('Could not load the sample data workbook:', error.message);
    }
  }
}
server.listen(port, host, () => {
  console.log(`Intelligent Student 360 backend active at http://${host}:${port}`);
});

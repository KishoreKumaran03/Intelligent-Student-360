/**
 * Shared workspace state.
 *
 * Services read and write JSON documents by key (requests, reservations, notifications, ...).
 * Reads stay synchronous from the local copy in localStorage; writes are applied locally at once
 * and sent to the server, which stores them in MongoDB and merges concurrent edits by record id.
 * While signed in, the browser keeps a live event stream open (GET /api/events). The server sends a
 * small message whenever anything is stored, and the browser pulls the change at once, so changes
 * made by other people (a student's lab booking, an HOD decision) appear within a moment. Polling
 * stays as a safety net: every 15 seconds while the stream is up, every 3 seconds while it is down,
 * and at once when the tab comes back into view.
 *
 * The server checks every write against the role rules (backend/rules.js). A refused write is put
 * back to the server's copy here, and a `student360:sync-rejected` event carries the reason.
 */
import { api, sessionToken } from '../services/apiClient';

const PREFIX = 'student360.demo.';
const POLL_MS = 3000;
const LIVE_POLL_MS = 15000;

const server = new Map();   // key -> { value, version } last confirmed by the server
const pending = new Map();  // key -> latest local value waiting to be sent
const listeners = new Set();
let seq = 0;
let timer = null;
let flushTimer = null;
let running = false;
let polling = false;
let pollAgain = false;
let lastPoll = 0;
let stream = null;
let retryMs = 2000;
let status = { online: false, live: false, lastSync: null, error: null };

const read = key => { try { const raw = localStorage.getItem(PREFIX + key); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; } };
const writeLocal = (key, value) => { try { if (value === null || value === undefined) localStorage.removeItem(PREFIX + key); else localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* storage full or disabled */ } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function setStatus(next) {
  status = { ...status, ...next };
  for (const listener of listeners) { try { listener(status); } catch { /* ignore */ } }
}

function announceRemoteChange(keys) {
  if (typeof window !== 'undefined' && keys.length) window.dispatchEvent(new CustomEvent('student360:data-change', { detail: { remote: true, keys } }));
}

export function readDemoState(key, fallback) {
  const value = read(key);
  return value === undefined ? fallback : value;
}

export function writeDemoState(key, value) {
  writeLocal(key, value);
  if (running) { pending.set(key, value); scheduleFlush(); }
  return true;
}

export function clearDemoState(key) {
  try {
    const keys = key ? [key] : Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length));
    keys.forEach(k => localStorage.removeItem(PREFIX + k));
  } catch { /* Browser storage can be disabled. */ }
}

function scheduleFlush() {
  window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(flush, 120);
}

async function flush() {
  for (const [key, value] of [...pending.entries()]) {
    const known = server.get(key);
    try {
      const result = await api(`/api/state/${encodeURIComponent(key)}`, { method: 'PUT', body: { value, base: known?.value, baseVersion: known?.version } });
      server.set(key, { value: result.value, version: result.version });
      if (pending.get(key) === value) pending.delete(key);
      if (!same(result.value, read(key)) && !pending.has(key)) { writeLocal(key, result.value); announceRemoteChange([key]); }
      setStatus({ online: true, error: null, lastSync: new Date().toISOString() });
    } catch (error) {
      setStatus({ online: !error.offline, error: error.offline ? error.message : null });
      if (error.status === 401) { stopSync(); return; }
      if (error.offline) return; // keep pending; retried on the next poll
      // Refused by the server (a role rule, too large, invalid): go back to the server's copy.
      pending.delete(key);
      writeLocal(key, known?.value);
      announceRemoteChange([key]);
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('student360:sync-rejected', { detail: { key, message: error.message } }));
    }
  }
}

function apply(entries) {
  const changed = [];
  for (const entry of entries) {
    server.set(entry.key, { value: entry.value, version: entry.version });
    if (pending.has(entry.key)) continue; // our own unsent edit wins locally until it is merged
    if (!same(entry.value, read(entry.key))) { writeLocal(entry.key, entry.value); changed.push(entry.key); }
  }
  return changed;
}

async function poll() {
  if (!running) return;
  if (polling) { pollAgain = true; return; }
  polling = true;
  lastPoll = Date.now();
  try {
    if (pending.size) await flush();
    const changes = await api(`/api/sync?since=${seq}`, { timeout: 6000 });
    seq = changes.seq;
    const changed = apply(changes.state);
    if (changes.collections.length) {
      const { dataStore } = await import('../services/dataStore');
      await dataStore.syncFromBackend();
    }
    setStatus({ online: true, error: null, lastSync: new Date().toISOString() });
    announceRemoteChange(changed);
  } catch (error) {
    setStatus({ online: false, error: error.message });
    if (error.status === 401) stopSync();
  } finally {
    polling = false;
    if (pollAgain) { pollAgain = false; poll(); }
  }
}

/** Safety-net polling: often while the live stream is down, rarely while it is up. */
function tick() {
  if (document.visibilityState === 'hidden' && status.live) return;
  if (status.live && Date.now() - lastPoll < LIVE_POLL_MS) return;
  poll();
}

function onVisible() { if (document.visibilityState === 'visible') poll(); }

function handleEvent(block) {
  let type = 'message';
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) type = line.slice(6).trim();
    else if (line.startsWith('data:')) data += line.slice(5).trim();
  }
  if (!data) return;
  let payload = null;
  try { payload = JSON.parse(data); } catch { return; }
  if (type === 'change') poll();
  window.dispatchEvent(new CustomEvent('student360:live', { detail: { type, data: payload } }));
}

/** Keep one live event stream open while signed in; reconnect with a growing delay if it drops. */
async function openStream() {
  if (!running) return;
  const controller = new AbortController();
  stream = controller;
  try {
    const response = await fetch('/api/events', { headers: { authorization: `Bearer ${sessionToken()}` }, signal: controller.signal });
    if (response.status === 401) { stopSync(); return; }
    if (!response.ok || !response.body) throw new Error(`Live updates unavailable (${response.status}).`);
    retryMs = 2000;
    setStatus({ live: true });
    poll(); // catch up on anything stored while the stream was down
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value.replace(/\r\n/g, '\n');
      let end;
      while ((end = buffer.indexOf('\n\n')) >= 0) { handleEvent(buffer.slice(0, end)); buffer = buffer.slice(end + 2); }
    }
  } catch { /* network drop or stopped: handled below */ }
  if (stream !== controller || !running) return;
  stream = null;
  setStatus({ live: false });
  window.setTimeout(openStream, retryMs);
  retryMs = Math.min(retryMs * 2, 30000);
}

/**
 * Load the shared state from the server, then keep it in sync. Local documents the server does not
 * have yet (for example, work done offline) are uploaded. Resolves to false when the server is unreachable.
 */
export async function startSync() {
  stopSync();
  try {
    const snapshot = await api('/api/state', { timeout: 8000 });
    seq = snapshot.seq;
    server.clear();
    apply(snapshot.entries);
    running = true;
    const onServer = new Set(snapshot.entries.map(entry => entry.key));
    for (const localKey of Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).map(k => k.slice(PREFIX.length))) {
      const value = read(localKey);
      if (!onServer.has(localKey) && value !== undefined) pending.set(localKey, value);
    }
    if (pending.size) await flush();
    timer = window.setInterval(tick, POLL_MS);
    window.addEventListener('focus', poll);
    document.addEventListener('visibilitychange', onVisible);
    openStream();
    setStatus({ online: true, error: null, lastSync: new Date().toISOString() });
    return true;
  } catch (error) {
    setStatus({ online: false, error: error.message });
    return false;
  }
}

export function stopSync() {
  running = false;
  window.clearInterval(timer);
  window.clearTimeout(flushTimer);
  if (typeof window !== 'undefined') window.removeEventListener('focus', poll);
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  const open = stream;
  stream = null;
  open?.abort();
  timer = null;
  if (status.live) setStatus({ live: false });
}

export function syncStatus() { return status; }
export function onSyncStatus(listener) { listeners.add(listener); return () => listeners.delete(listener); }

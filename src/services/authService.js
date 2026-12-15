/**
 * authService.js
 * Accounts live on the server (MongoDB, scrypt-hashed passwords, session tokens).
 * If the server cannot be reached, sign-in falls back to accounts stored in this browser
 * so the workspace still opens; such sessions are marked `offline` and nothing is shared.
 */
import { api } from './apiClient';

const STORAGE_KEY = 'is360.auth';
const SESSION_KEY = 'is360.session';

// Role-to-account-type mapping
export const ROLE_DEFAULTS = {
  HOD:     { label: 'Head of Department',  color: '#4f5ae8', bg: '#eef0fe' },
  Tutor:   { label: 'Tutor / Mentor',      color: '#5b9177', bg: '#eaf5ef' },
  Faculty: { label: 'Faculty',             color: '#7a62b0', bg: '#f2edfa' },
  Student: { label: 'Student',             color: '#b35d5d', bg: '#faeaea' },
  Office:  { label: 'Office Administration', color: '#7a8a9e', bg: '#f0f2f5' },
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Offline fallback only: browser-local accounts. Not a security boundary.
function simpleHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
  return (h >>> 0).toString(36);
}

function readAccounts() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}

function writeAccounts(accounts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
}

function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!s || !s.id || !s.role) return null;
    const expires = s.expiresAt ? Date.parse(s.expiresAt) : s.createdAt + 24 * 60 * 60 * 1000;
    if (Date.now() > expires) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function writeSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function toSession({ user, token, expiresAt }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, institutionId: user.institutionId || '', initials: user.initials, token, expiresAt, createdAt: Date.now(), offline: false };
}

function localSignUp({ name, email, role, password, institutionId }) {
  const accounts = readAccounts();
  if (accounts.find(a => a.email === email)) return { ok: false, error: 'An account with this email already exists. Sign in instead.' };
  const user = { id: `usr_${Date.now()}`, name, email, role, institutionId: (institutionId || '').trim().toUpperCase(), passwordHash: simpleHash(password), createdAt: Date.now(), initials: name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() };
  writeAccounts([...accounts, user]);
  const session = { id: user.id, name, email, role, institutionId: user.institutionId, initials: user.initials, createdAt: Date.now(), offline: true };
  writeSession(session);
  return { ok: true, session };
}

function localSignIn({ email, password }) {
  const user = readAccounts().find(a => a.email === email);
  if (!user || user.passwordHash !== simpleHash(password)) return { ok: false, error: 'The server is unreachable and no account saved in this browser matches. Start the backend and try again.' };
  const session = { id: user.id, name: user.name, email: user.email, role: user.role, institutionId: user.institutionId || '', initials: user.initials, createdAt: Date.now(), offline: true };
  writeSession(session);
  return { ok: true, session };
}

export const authService = {
  /** The stored session, if any (not yet confirmed with the server). */
  getSession() {
    return readSession();
  },

  async signUp({ name, email, role, password, institutionId }) {
    const trimEmail = (email || '').trim().toLowerCase();
    const trimName = (name || '').trim();
    if (trimName.length < 2) return { ok: false, error: 'Full name must be at least 2 characters.' };
    if (!EMAIL.test(trimEmail)) return { ok: false, error: 'Enter a valid email address.' };
    if (!password || password.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
    if (!ROLE_DEFAULTS[role]) return { ok: false, error: 'Select a valid role.' };
    if (role === 'Student' && !(institutionId || '').trim()) return { ok: false, error: 'Enter your register number so your account links to your student record.' };
    try {
      const session = toSession(await api('/api/auth/signup', { method: 'POST', body: { name: trimName, email: trimEmail, role, password, institutionId }, token: '' }));
      writeSession(session);
      return { ok: true, session };
    } catch (error) {
      if (error.offline) return localSignUp({ name: trimName, email: trimEmail, role, password, institutionId });
      return { ok: false, error: error.message };
    }
  },

  async signIn({ email, password }) {
    const trimEmail = (email || '').trim().toLowerCase();
    if (!trimEmail) return { ok: false, error: 'Enter your email address.' };
    if (!password) return { ok: false, error: 'Enter your password.' };
    try {
      const session = toSession(await api('/api/auth/signin', { method: 'POST', body: { email: trimEmail, password }, token: '' }));
      writeSession(session);
      return { ok: true, session };
    } catch (error) {
      if (error.offline) return localSignIn({ email: trimEmail, password });
      return { ok: false, error: error.message };
    }
  },

  /**
   * Confirm a stored session with the server. Returns the refreshed session, the same session
   * marked offline when the server is unreachable, or null when the server rejects it.
   */
  async validate(session) {
    if (!session?.token) return session ? { ...session, offline: true } : null;
    try {
      const { user } = await api('/api/auth/me', { token: session.token });
      const next = { ...session, name: user.name, role: user.role, institutionId: user.institutionId || '', initials: user.initials, offline: false };
      writeSession(next);
      return next;
    } catch (error) {
      if (error.offline) return { ...session, offline: true };
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  },

  signOut() {
    const token = readSession()?.token;
    localStorage.removeItem(SESSION_KEY);
    if (token) api('/api/auth/signout', { method: 'POST', token }).catch(() => {});
  },

  async changePassword({ currentPassword, newPassword }) {
    try { await api('/api/auth/password', { method: 'POST', body: { currentPassword, newPassword } }); return { ok: true }; }
    catch (error) { return { ok: false, error: error.message }; }
  },

  /** HOD and Office only. */
  async listAccounts() {
    return api('/api/auth/accounts');
  },
};

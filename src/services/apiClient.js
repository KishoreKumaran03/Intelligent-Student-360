/**
 * Small fetch wrapper for the backend API: adds the session token and turns
 * error responses into Error objects with `status` and `code`.
 */
const SESSION_KEY = 'is360.session';

export function sessionToken() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')?.token || ''; } catch { return ''; }
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
  /** True when the server could not be reached at all (or the database behind it is down). */
  get offline() { return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504; }
}

export async function api(path, { method = 'GET', body, timeout = 8000, token = sessionToken() } = {}) {
  let response;
  try {
    response = await fetch(path, {
      method,
      headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new ApiError('The server could not be reached.', 0, 'NETWORK');
  }
  let data = null;
  try { data = await response.json(); } catch { data = null; }
  if (!response.ok) throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status, data?.code);
  return data;
}

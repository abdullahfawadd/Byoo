import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { fetch } from 'expo/fetch';
import type { User } from '@byoo/contracts';
import { resolveApiBase } from './endpoint';

export const apiBase = resolveApiBase(process.env.EXPO_PUBLIC_API_URL, __DEV__);
export const requestKey = () => Crypto.randomUUID();
const storageKey = 'byoo.session.v2';
export type Session = { user: User; accessToken: string; refreshToken: string };
let session: Session | null = null;
let rotate: Promise<Session | null> | undefined;
let epoch = 0;
let storageWrite = Promise.resolve();
let listener: (session: Session | null) => void = () => {};

export function onSession(fn: typeof listener) { listener = fn; return () => { listener = () => {}; }; }
export async function saveSession(value: Session | null) {
  epoch++;
  session = value;
  listener(value);
  storageWrite = storageWrite.catch(() => {}).then(async () => {
    if (value && apiBase) await SecureStore.setItemAsync(storageKey, JSON.stringify({ endpoint: apiBase, session: value }));
    else await SecureStore.deleteItemAsync(storageKey);
  });
  await storageWrite;
}

export async function hydrateSession() {
  if (!apiBase) return null;
  const stored = await SecureStore.getItemAsync(storageKey);
  if (!stored) return null;
  try {
    const saved = JSON.parse(stored) as { endpoint?: string; session?: Session };
    if (saved.endpoint === apiBase && saved.session?.accessToken && saved.session.refreshToken && saved.session.user?.id) {
      session = saved.session;
      return session;
    }
  } catch { /* Malformed saved sessions are cleared below. */ }
  await saveSession(null);
  return session;
}
export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function send(path: string, body?: unknown, token?: string, key?: string) {
  if (!apiBase) throw new ApiError('This build is missing its Byoo service connection. Install the latest connected release.', 0);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(apiBase + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Accept: 'application/json', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }), ...(key && { 'Idempotency-Key': key }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      redirect: 'error',
    });
    return { status: response.status, ok: response.ok, data: await response.json().catch(() => null) };
  } catch { throw new ApiError('Could not reach Byoo. Check your connection and try again.', 0); }
  finally { clearTimeout(timeout); }
}
function read<T>(response: Awaited<ReturnType<typeof send>>): T {
  const { data } = response;
  if (!response.ok) throw new ApiError(data?.error?.message || 'Request failed (' + response.status + ').', response.status, data?.error?.code);
  return data as T;
}
async function refresh() {
  const old = session;
  const generation = epoch;
  if (!old) return null;
  const res = await send('/auth/refresh', { refreshToken: old.refreshToken, client: 'mobile' });
  if (generation !== epoch) return session;
  if (res.status === 401 || res.status === 403) { await saveSession(null); return null; }
  const next = read<Session>(res);
  if (generation === epoch) await saveSession(next);
  return session;
}
export async function api<T>(path: string, body?: unknown, key?: string): Promise<T> {
  const oldToken = session?.accessToken;
  const oldUserId = session?.user.id;
  let response = await send(path, body, oldToken, key);
  if (response.status === 401 && oldToken && !['/auth/refresh','/auth/logout','/auth/verify-otp','/auth/request-otp','/auth/password/signup','/auth/password/signin'].includes(path)) {
    if (oldToken === session?.accessToken) { rotate ??= refresh().finally(() => { rotate = undefined; }); await rotate; }
    if (session && session.user.id === oldUserId) response = await send(path, body, session.accessToken, key);
  }
  if (oldUserId && oldUserId !== session?.user.id) {
    throw new ApiError('Your session changed. Sign in again to continue.', 401, 'SESSION_CHANGED');
  }
  return read<T>(response);
}
export async function updateUser(user: User) { if (session) await saveSession({ ...session, user }); }
export async function signOut() {
  try { await api('/auth/logout', { refreshToken: session?.refreshToken, client: 'mobile' }); }
  finally { await saveSession(null); }
}
export function query(path: string, values: Record<string, string | number | null | undefined>) {
  const params = Object.entries(values).filter(([, v]) => v != null && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
  return path + (params.length ? '?' + params.join('&') : '');
}

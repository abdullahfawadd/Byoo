import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@byoo/contracts';
import { reviewOrigin } from './format';

const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://10.0.2.2:4000';
export let apiBase = configured.endsWith('/v1') ? configured : configured + '/v1';
export const reviewBuild = process.env.EXPO_PUBLIC_BYOO_REVIEW === '1';
const reviewOriginKey = 'byoo.review-origin.v1';
export const requestKey = () => Crypto.randomUUID();
const storageKey = 'byoo.session.v1';
export type Session = { user: User; accessToken: string; refreshToken: string };
let session: Session | null = null;
let rotate: Promise<Session | null> | undefined;
let epoch = 0;
let listener: (session: Session | null) => void = () => {};

export function onSession(fn: typeof listener) { listener = fn; return () => { listener = () => {}; }; }
export async function saveSession(value: Session | null) {
  epoch++;
  session = value;
  listener(value);
  if (value) await SecureStore.setItemAsync(storageKey, JSON.stringify(value));
  else await SecureStore.deleteItemAsync(storageKey);
}
export async function hydrateSession() {
  if (reviewBuild) {
    const saved = await AsyncStorage.getItem(reviewOriginKey);
    if (saved) apiBase = saved + '/v1';
  }
  const stored = await SecureStore.getItemAsync(storageKey);
  if (!stored) return null;
  try { session = JSON.parse(stored) as Session; }
  catch { await saveSession(null); }
  return session;
}
export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

export function currentServer() {
  return apiBase.replace(/\/v1$/, '');
}

export async function setReviewServer(input: string) {
  if (!reviewBuild) throw new Error('Choose an API in a Byoo review build.');
  const origin = reviewOrigin(input);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let response: Response;
  try {
    response = await fetch(origin + '/v1/health', { signal: controller.signal });
  } catch {
    throw new Error('The phone could not reach that Byoo server.');
  } finally {
    clearTimeout(timeout);
  }
  const status = await response.json().catch(() => null);
  if (!response.ok || status?.service !== 'byoo-api') throw new Error('This address did not respond as a Byoo API.');
  if (currentServer() !== origin) {
    await saveSession(null);
    await AsyncStorage.setItem(reviewOriginKey, origin);
    apiBase = origin + '/v1';
  }
  return origin;
}
async function send(path: string, body?: unknown, token?: string, key?: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    return await fetch(apiBase + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Accept: 'application/json', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: 'Bearer ' + token }), ...(key && { 'Idempotency-Key': key }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch { throw new ApiError('Could not reach Byoo. Check your connection and try again.', 0); }
  finally { clearTimeout(timeout); }
}
async function read<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error?.message || 'Request failed (' + response.status + ').', response.status);
  return data as T;
}
async function refresh() {
  const old = session;
  const generation = epoch;
  if (!old) return null;
  const res = await send('/auth/refresh', { refreshToken: old.refreshToken, client: 'mobile' });
  if (generation !== epoch) return session;
  if (res.status === 401 || res.status === 403) { await saveSession(null); return null; }
  const next = await read<Session>(res);
  if (generation === epoch) await saveSession(next);
  return session;
}
export async function api<T>(path: string, body?: unknown, key?: string): Promise<T> {
  const oldToken = session?.accessToken;
  let response = await send(path, body, oldToken, key);
  if (response.status === 401 && oldToken && !['/auth/refresh','/auth/logout','/auth/verify-otp','/auth/request-otp'].includes(path)) {
    if (oldToken === session?.accessToken) { rotate ??= refresh().finally(() => { rotate = undefined; }); await rotate; }
    if (session) response = await send(path, body, session.accessToken, key);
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

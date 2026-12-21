export const pendingGoogle = 'byoo.google.v1';

export function googleAttempt(raw: string | null, code: unknown, state: unknown, now = Date.now()) {
  const attempt = JSON.parse(raw || 'null');
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code) ||
      typeof state !== 'string' || !/^[a-f0-9]{64}$/.test(state) || state !== attempt?.state ||
      typeof attempt.verifier !== 'string' || !/^[a-f0-9]{64}$/.test(attempt.verifier) ||
      !Number.isFinite(attempt.started) || attempt.started > now || now - attempt.started > 600_000) {
    throw new Error('Start Google sign-in again.');
  }
  return { code, verifier: attempt.verifier as string, returnTo: typeof attempt.returnTo === 'string' ? attempt.returnTo : undefined };
}

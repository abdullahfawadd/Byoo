export const googleReturn = 'byoo://google-return';

// Match the exact wire format emitted by the market. Avoid platform-specific
// URL implementations, duplicate parameters and ambiguous redirect targets.
export function googleCode(link: string, expectedState: string) {
  const match = /^byoo:\/\/google-return\?code=([A-Za-z0-9_-]{43})&state=([a-f0-9]{64})$/.exec(link);
  if (!match || match[2] !== expectedState) throw new Error('Start Google sign-in again.');
  return match[1]!;
}

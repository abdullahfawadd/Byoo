import { googleReturn } from '../lib/google-return';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  // WebBrowser owns this event. Router must not navigate away from onboarding
  // or put the one-time code in navigation history. Cold starts lost the verifier.
  if (path.startsWith(googleReturn + '?')) return initial ? '/onboarding' : null;
  return path;
}

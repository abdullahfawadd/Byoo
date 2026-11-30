const developmentApi = 'http://10.0.2.2:4000';

export function resolveApiBase(configured: string | undefined, development: boolean): string | null {
  const input = configured?.trim() || (development ? developmentApi : '');
  const match = /^(https?):\/\/(\[[a-f0-9:]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?(?:\/v1)?\/*$/i.exec(input);
  if (!match) return null;
  const scheme = match[1]!.toLowerCase();
  const host = match[2]!.toLowerCase();
  const port = match[3];
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null;
  if (!development && (scheme !== 'https' || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*$/.test(host) || /\.(?:test|invalid|local|localhost)$/.test(host))) return null;
  return `${scheme}://${host}${port ? `:${Number(port)}` : ''}/v1`;
}

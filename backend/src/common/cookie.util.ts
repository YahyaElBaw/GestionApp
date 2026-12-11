/**
 * Lightweight RFC 6265 Cookie header parser.
 */
export const AUTH_COOKIE_NAME = 'access_token';

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader || typeof cookieHeader !== 'string') {
    return {};
  }

  const result: Record<string, string> = {};
  for (const pair of cookieHeader.split(';')) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const rawKey = pair.slice(0, eqIndex).trim();
    let rawVal = pair.slice(eqIndex + 1).trim();
    if (!rawKey) {
      continue;
    }
    if (rawVal.length >= 2 && rawVal.startsWith('"') && rawVal.endsWith('"')) {
      rawVal = rawVal.slice(1, -1);
    }
    try {
      result[rawKey] = decodeURIComponent(rawVal);
    } catch {
      result[rawKey] = rawVal;
    }
  }
  return result;
}

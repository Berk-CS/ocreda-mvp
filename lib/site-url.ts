export const CANONICAL_SITE_ORIGIN = 'https://ocreda.com';
/** Temporary for the initial rollout so the redirect can be rolled back without a cached 308. */
export const CANONICAL_REDIRECT_STATUS = 307;

/** Production hostnames that must never serve the app directly. */
export const NON_CANONICAL_PRODUCTION_HOSTS = new Set([
  'www.ocreda.com',
  'ocreda-mvp-v1-lemon.vercel.app',
  'ocreda-mvp-olive.vercel.app',
]);

function hostnameFromHeader(value: string): string {
  return value
    .split(',')[0]
    .trim()
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
    .toLowerCase();
}

/** Returns a canonical URL only for a production hostname that must redirect. */
export function canonicalRedirectUrl(requestUrl: URL, requestHost: string): URL | null {
  if (!NON_CANONICAL_PRODUCTION_HOSTS.has(hostnameFromHeader(requestHost))) return null;
  return new URL(`${requestUrl.pathname}${requestUrl.search}`, CANONICAL_SITE_ORIGIN);
}

function validConfiguredOrigin(value: string | undefined): string | null {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Public origin used in links that leave the app, such as auth callbacks and
 * shared-note URLs. Set NEXT_PUBLIC_SITE_URL only for the Vercel Production
 * environment; previews and localhost then continue using their own origin.
 */
export function resolvePublicSiteOrigin(configuredValue: string | undefined, browserOrigin?: string): string {
  const configured = validConfiguredOrigin(configuredValue);
  if (configured) return configured;
  if (browserOrigin) return browserOrigin.replace(/\/$/, '');
  return CANONICAL_SITE_ORIGIN;
}

export function publicSiteOrigin(): string {
  return resolvePublicSiteOrigin(
    process.env.NEXT_PUBLIC_SITE_URL,
    typeof window !== 'undefined' ? window.location.origin : undefined,
  );
}

export function publicSiteUrl(path: string, origin = publicSiteOrigin()): string {
  // Callers only need paths on this application. Treat a protocol-relative
  // value as a path instead of allowing it to become an open redirect.
  const safePath = `/${path.replace(/^\/+/, '')}`;
  return new URL(safePath, `${origin}/`).toString();
}

export function authCallbackSiteUrl(shareToken: string | null, origin = publicSiteOrigin()): string {
  const callback = new URL(publicSiteUrl('/auth/callback', origin));
  if (shareToken) callback.searchParams.set('share', shareToken);
  return callback.toString();
}

export function sharedNoteSiteUrl(token: string, origin = publicSiteOrigin()): string {
  return publicSiteUrl(`/s/${token}`, origin);
}

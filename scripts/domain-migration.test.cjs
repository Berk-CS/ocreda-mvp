const assert = require('node:assert/strict');

const {
  CANONICAL_SITE_ORIGIN,
  CANONICAL_REDIRECT_STATUS,
  authCallbackSiteUrl,
  canonicalRedirectUrl,
  publicSiteUrl,
  resolvePublicSiteOrigin,
  sharedNoteSiteUrl,
} = require('../.domain-build/site-url.js');

let passed = 0;

function test(name, run) {
  try {
    run();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    console.error(`  not ok  ${name}`);
    throw error;
  }
}

test('the initial rollout uses a temporary redirect status', () => {
  assert.equal(CANONICAL_REDIRECT_STATUS, 307);
});

test('a Google OAuth callback keeps code, state, and shared-note query parameters', () => {
  const request = new URL('https://www.ocreda.com/auth/callback?code=oauth-code&state=oauth-state&share=abc12345');
  assert.equal(
    canonicalRedirectUrl(request, 'www.ocreda.com')?.toString(),
    'https://ocreda.com/auth/callback?code=oauth-code&state=oauth-state&share=abc12345',
  );
});

test('an email callback keeps encoded token and redirect query parameters', () => {
  const request = new URL('https://ocreda-mvp-v1-lemon.vercel.app/auth/callback?token_hash=email-token&type=magiclink&redirect_to=%2Fs%2Fabc12345');
  assert.equal(
    canonicalRedirectUrl(request, 'ocreda-mvp-v1-lemon.vercel.app')?.toString(),
    'https://ocreda.com/auth/callback?token_hash=email-token&type=magiclink&redirect_to=%2Fs%2Fabc12345',
  );
});

test('both legacy Vercel production hosts redirect and keep shared-link queries', () => {
  for (const host of ['ocreda-mvp-v1-lemon.vercel.app', 'ocreda-mvp-olive.vercel.app']) {
    const request = new URL(`https://${host}/s/abc12345?utm_source=email&next=%2Fnotes%3Fx%3D1`);
    assert.equal(
      canonicalRedirectUrl(request, host)?.toString(),
      'https://ocreda.com/s/abc12345?utm_source=email&next=%2Fnotes%3Fx%3D1',
    );
  }
});

test('host matching accepts casing, a port, a trailing dot, and forwarded-host lists', () => {
  const request = new URL('http://127.0.0.1:3000/profile?tab=billing');
  assert.equal(
    canonicalRedirectUrl(request, ' WWW.OCREDA.COM.:443, proxy.internal ')?.toString(),
    'https://ocreda.com/profile?tab=billing',
  );
});

test('the canonical domain never redirects to itself', () => {
  assert.equal(canonicalRedirectUrl(new URL('https://ocreda.com/profile'), 'ocreda.com'), null);
});

test('localhost and arbitrary Vercel previews are not canonicalized', () => {
  assert.equal(canonicalRedirectUrl(new URL('http://localhost:3000/auth'), 'localhost:3000'), null);
  assert.equal(canonicalRedirectUrl(new URL('https://feature-123-team.vercel.app/auth'), 'feature-123-team.vercel.app'), null);
});

test('production configuration wins while preview and localhost fall back to their own origins', () => {
  assert.equal(resolvePublicSiteOrigin('https://ocreda.com/', 'https://legacy.example'), CANONICAL_SITE_ORIGIN);
  assert.equal(resolvePublicSiteOrigin(undefined, 'https://feature-123-team.vercel.app'), 'https://feature-123-team.vercel.app');
  assert.equal(resolvePublicSiteOrigin(undefined, 'http://localhost:3000/'), 'http://localhost:3000');
  assert.equal(resolvePublicSiteOrigin('javascript:alert(1)', 'http://localhost:3000'), 'http://localhost:3000');
});

test('OAuth and email callbacks retain a shared-note token as a query parameter', () => {
  assert.equal(
    authCallbackSiteUrl('abc-12345', CANONICAL_SITE_ORIGIN),
    'https://ocreda.com/auth/callback?share=abc-12345',
  );
  assert.equal(authCallbackSiteUrl(null, CANONICAL_SITE_ORIGIN), 'https://ocreda.com/auth/callback');
});

test('new shared-note links use the requested origin', () => {
  assert.equal(sharedNoteSiteUrl('abc12345', CANONICAL_SITE_ORIGIN), 'https://ocreda.com/s/abc12345');
  assert.equal(sharedNoteSiteUrl('abc12345', 'http://localhost:3000'), 'http://localhost:3000/s/abc12345');
});

test('site paths cannot escape to a protocol-relative external origin', () => {
  assert.equal(publicSiteUrl('//evil.example/path', CANONICAL_SITE_ORIGIN), 'https://ocreda.com/evil.example/path');
});

console.log(`\n${passed}/${passed} domain migration tests passed`);

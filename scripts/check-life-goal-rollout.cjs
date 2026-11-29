const { loadEnvConfig } = require('@next/env');

// Match the app's standard environment files. Run from the app directory.
loadEnvConfig(process.cwd());

async function main() {
  const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: key } = process.env;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.');

  const endpoint = new URL(url);
  console.log(`Checking ${endpoint.origin}`);

  async function probe(path) {
    const response = await fetch(new URL(path, endpoint), {
      headers: { apikey: key },
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    });
    const body = await response.json().catch(() => null);
    return { status: response.status, ok: response.ok, code: body?.code };
  }

  // Zero rows are requested. The RPC must exist but reject anonymous callers.
  const [columns, onboarding] = await Promise.all([
    probe('/rest/v1/user_settings?select=life_goal,life_background,life_goal_onboarding_completed_at&limit=0'),
    probe('/rest/v1/rpc/life_goal_onboarding_due'),
  ]);
  const columnsReady = columns.ok;
  const onboardingReady = [401, 403].includes(onboarding.status) && onboarding.code === '42501';

  function report(label, ready, result) {
    console.log(`${ready ? 'PASS' : 'FAIL'} ${label} (HTTP ${result.status}${result.code ? `, ${result.code}` : ''})`);
  }

  report('Profile columns are available', columnsReady, columns);
  report('Onboarding function exists and denies anonymous access', onboardingReady, onboarding);
  if (!columnsReady || !onboardingReady) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Rollout check failed: ${error.message}`);
  process.exitCode = 1;
});

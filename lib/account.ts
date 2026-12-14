import { supabase } from './supabase';
import { IS_LOCAL_MODE } from '@/dev/local-mode';  // DEV-LOCAL-MODE

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Tells the sign-in page to confirm the deletion, once. */
export const ACCOUNT_DELETED_FLAG = 'ocreda-account-deleted';

/**
 * Deletes the signed-in person's account, notes and subscription for good, and
 * clears what this browser kept for them. Throws, with nothing signed out, if
 * the server could not do it.
 */
export async function deleteAccount(userId: string): Promise<void> {
  if (IS_LOCAL_MODE) throw new Error('Localhost test account: nothing was deleted. On the real site the account would be gone now.');  // DEV-LOCAL-MODE
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in again to continue.');
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm: 'DELETE' }),
    });
  } catch {
    throw new Error("We couldn't reach the server, so we can't tell if your account was deleted. Please try again.");
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: unknown } | null;
    throw new Error(typeof payload?.error === 'string' ? payload.error : "We couldn't delete your account. Please try again.");
  }

  // Saved searches, Domains and choices are kept under keys that carry the user id.
  try {
    Object.keys(localStorage).filter((key) => key.includes(userId)).forEach((key) => localStorage.removeItem(key));
    sessionStorage.setItem(ACCOUNT_DELETED_FLAG, '1');
  } catch { /* storage off: nothing was kept */ }
  // Only this browser: the account behind the session no longer exists to sign out of.
  await supabase.auth.signOut({ scope: 'local' });
}

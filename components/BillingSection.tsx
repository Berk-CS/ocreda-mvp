'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader as Loader2 } from 'lucide-react';
import AdminBillingTest from '@/components/AdminBillingTest';
import Paywall from '@/components/Paywall';
import { BillingAccess, canTestBilling, notifyBillingChanged, openBillingPortal } from '@/lib/billing';
import { IS_LOCAL_MODE } from '@/dev/local-mode';  // DEV-LOCAL-MODE
import LocalBillingSwitch from '@/app/local-billing/LocalBillingSwitch';  // DEV-LOCAL-MODE

/**
 * The profile's plan box: the only place the free trial is mentioned while it
 * runs. Shows the trial's end date, or the plan and next billing date with
 * "Manage billing", or the subscribe choice once the trial is over.
 */
export default function BillingSection({ access }: { access: BillingAccess | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [returned, setReturned] = useState<'confirming' | 'slow' | 'confirmed' | 'canceled' | null>(null);
  // Before launch only admins see this box, to reach "Test the subscription".
  const notLaunched = access?.reason === 'not_launched';
  const [canTest, setCanTest] = useState(false);
  // Asked once, so "Stop testing" doesn't make the box blink out while it loads.
  useEffect(() => {
    if (IS_LOCAL_MODE) return;
    let active = true;
    void canTestBilling().then((value) => { if (active) setCanTest(value); });
    return () => { active = false; };
  }, []);

  // Back from Stripe Checkout, which adds ?billing=… to the address.
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get('billing');
    if (value !== 'success' && value !== 'canceled') return;
    setReturned(value === 'success' ? 'confirming' : 'canceled');
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // Stripe's webhook marks the account as subscribed a moment after the person
  // is back, so keep reading until it lands.
  const waiting = returned === 'confirming' || returned === 'slow';
  useEffect(() => {
    if (!waiting) return;
    const poll = window.setInterval(notifyBillingChanged, 2000);
    const slow = window.setTimeout(() => setReturned('slow'), 30_000);
    const stop = window.setTimeout(() => window.clearInterval(poll), 180_000);
    return () => { window.clearInterval(poll); window.clearTimeout(slow); window.clearTimeout(stop); };
  }, [waiting]);
  useEffect(() => {
    if (waiting && access?.reason === 'subscribed') setReturned('confirmed');
  }, [waiting, access]);

  const manage = async () => {
    setBusy(true);
    setError('');
    try {
      await openBillingPortal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Before launch nobody pays, so there is nothing to show, except to admins
  // (the test switch) and in the local preview.
  if (!IS_LOCAL_MODE && (!access || (notLaunched && !canTest))) return null;  // DEV-LOCAL-MODE

  const day = (iso: string | null) => (iso ? format(new Date(iso), 'MMM d, yyyy') : '');
  const plan = access?.planInterval === 'year' ? 'Yearly plan' : access?.planInterval === 'month' ? 'Monthly plan' : 'Subscribed';

  return (
    <div id="billing" className="bg-card border border-border rounded-2xl p-6 mb-4 shadow-sm">
      <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-4">Plan</h2>

      {waiting && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          {returned === 'slow'
            ? 'This is taking longer than usual. You don’t need to pay again. Check back here in a few minutes.'
            : 'Thanks! Confirming your payment…'}
        </p>
      )}
      {returned === 'confirmed' && access?.reason === 'subscribed' && (
        <p className="mb-3 text-sm text-[#487BE9]" role="status">You&apos;re subscribed. Thank you!</p>
      )}
      {returned === 'canceled' && <p className="mb-3 text-sm text-muted-foreground" role="status">Checkout was canceled. Nothing was charged.</p>}

      {/* No plan choice while a payment is being confirmed, so nobody pays twice. */}
      {waiting ? null : !access ? (
        <div className="h-12 rounded-xl bg-muted animate-pulse" />
      ) : access.reason === 'not_launched' ? (
        <p className="text-sm text-foreground">Subscriptions haven&apos;t launched <span className="text-muted-foreground">· AI features are free for everyone until then</span></p>
      ) : access.reason === 'trial' ? (
        <p className="text-sm text-foreground">Free trial <span className="text-muted-foreground">· ends {day(access.trialEndsAt)}</span></p>
      ) : access.reason === 'ended' ? (
        <Paywall compact lapsed={access.status === 'canceled' || access.status === 'unpaid'} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-foreground">{plan}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {access.reason === 'past_due'
                ? 'Your last payment didn’t go through. Stripe will try again; update your card to keep your plan.'
                : access.cancelAtPeriodEnd
                  ? `Canceled · access until ${day(access.currentPeriodEnd)}`
                  : access.currentPeriodEnd ? `Next billing date · ${day(access.currentPeriodEnd)}` : 'Active'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void manage()}
            disabled={busy}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-all disabled:opacity-60 ${access.reason === 'past_due' ? 'border-transparent bg-[#487BE9] text-white hover:bg-[#3d6ed7]' : 'border-border text-foreground hover:bg-accent'}`}
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {access.reason === 'past_due' ? 'Update card' : 'Manage billing'}
          </button>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}

      {access && !waiting && !IS_LOCAL_MODE && <AdminBillingTest access={access} />}
      {IS_LOCAL_MODE && <LocalBillingSwitch access={access} />}{/* DEV-LOCAL-MODE */}
    </div>
  );
}

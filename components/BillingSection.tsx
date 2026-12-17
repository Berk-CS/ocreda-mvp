'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader as Loader2, X } from 'lucide-react';
import AdminBillingTest from '@/components/AdminBillingTest';
import Paywall from '@/components/Paywall';
import { BillingAccess, canTestBilling, notifyBillingChanged, openBillingPortal } from '@/lib/billing';
import { IS_LOCAL_MODE } from '@/dev/local-mode';  // DEV-LOCAL-MODE
import LocalBillingSwitch from '@/app/local-billing/LocalBillingSwitch';  // DEV-LOCAL-MODE

/**
 * The profile's plan box: the only place the free trial is mentioned while it
 * runs. One compact row: the trial's end date, or the plan and next billing
 * date with "Change plan" and "Cancel plan" (Stripe's portal), or "See plans"
 * once the trial is over, which opens the plan choice in a dialog.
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

  const [busyFlow, setBusyFlow] = useState<'update' | 'cancel' | 'portal' | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  // From the pricing page's "Subscribe" (/profile#billing): open the plans at once.
  useEffect(() => {
    if ((access?.reason === 'ended' || access?.reason === 'trial') && window.location.hash === '#billing') setPlansOpen(true);
  }, [access?.reason]);
  useEffect(() => {
    if (!plansOpen) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setPlansOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [plansOpen]);

  const manage = async (flow?: 'update' | 'cancel') => {
    setBusy(true);
    setBusyFlow(flow ?? 'portal');
    setError('');
    try {
      await openBillingPortal(flow);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
      setBusyFlow(null);
    }
  };

  // Before launch nobody pays, so there is nothing to show, except to admins
  // (the test switch) and in the local preview.
  if (!IS_LOCAL_MODE && (!access || (notLaunched && !canTest))) return null;  // DEV-LOCAL-MODE

  const day = (iso: string | null) => (iso ? format(new Date(iso), 'MMM d, yyyy') : '');
  const lapsed = access?.status === 'canceled' || access?.status === 'unpaid';
  const plainButton = 'flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-all hover:bg-accent disabled:opacity-60';
  const primaryButton = 'flex items-center gap-1.5 rounded-lg bg-[#487BE9] px-3 py-1.5 text-sm font-medium text-white transition-all hover:bg-[#3d6ed7] disabled:opacity-60';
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

      {/* One compact row (Dec 17): what you have, and buttons. Plans open in a
          dialog, never inline. Nothing while a payment is being confirmed, so
          nobody pays twice. */}
      {waiting ? null : !access ? (
        <div className="h-10 rounded-xl bg-muted animate-pulse" />
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <div className="min-w-[12rem] flex-1">
            <p className="text-sm font-medium text-foreground">{
              access.reason === 'not_launched' ? 'Subscriptions haven’t launched'
                : access.reason === 'trial' ? 'Free trial'
                  : access.reason === 'ended' ? (lapsed ? 'Subscription ended' : 'Free trial ended')
                    : plan
            }</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{
              access.reason === 'not_launched' ? 'AI features are free for everyone until then.'
                : access.reason === 'trial' ? `Ends ${day(access.trialEndsAt)}`
                  : access.reason === 'ended' ? 'AI features are off. Your notes stay open.'
                    : access.reason === 'past_due' ? 'Your last payment didn’t go through. Stripe will try again.'
                      : access.cancelAtPeriodEnd ? `Canceled · access until ${day(access.currentPeriodEnd)}`
                    : access.status === 'trialing' && access.currentPeriodEnd ? `Free until ${day(access.currentPeriodEnd)} · first payment that day`
                        : access.currentPeriodEnd ? `Next billing date · ${day(access.currentPeriodEnd)}` : 'Active'
            }</p>
          </div>
          {access.reason === 'trial' && (
            <button type="button" onClick={() => setPlansOpen(true)} className={plainButton}>Subscribe now</button>
          )}
          {access.reason === 'ended' && (
            <button type="button" onClick={() => setPlansOpen(true)} className={primaryButton}>{lapsed ? 'Subscribe again' : 'See plans'}</button>
          )}
          {access.reason === 'past_due' && (
            <button type="button" onClick={() => void manage()} disabled={busy} className={primaryButton}>{busyFlow === 'portal' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Update card</button>
          )}
          {access.reason === 'subscribed' && (access.cancelAtPeriodEnd ? (
            <button type="button" onClick={() => void manage()} disabled={busy} className={plainButton}>{busyFlow === 'portal' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Renew plan</button>
          ) : (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void manage('update')} disabled={busy} className={plainButton}>{busyFlow === 'update' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Change plan</button>
              <button type="button" onClick={() => void manage('cancel')} disabled={busy} className={plainButton}>{busyFlow === 'cancel' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}Cancel plan</button>
            </div>
          ))}
        </div>
      )}
      {plansOpen && (access?.reason === 'ended' || access?.reason === 'trial') && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 backdrop-blur-[4px] sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setPlansOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label="Choose a plan" className="relative max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-2xl border border-border bg-card p-6 shadow-2xl sm:rounded-2xl">
            <button type="button" onClick={() => setPlansOpen(false)} aria-label="Close" className="absolute right-3 top-3 rounded-lg p-2 text-muted-foreground hover:bg-accent hover:text-foreground"><X className="h-4 w-4" /></button>
            <Paywall compact lapsed={lapsed} trialEndsAt={access.reason === 'trial' ? access.trialEndsAt : null} />
          </div>
        </div>
      )}
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}

      {access && !waiting && !IS_LOCAL_MODE && <AdminBillingTest access={access} />}
      {IS_LOCAL_MODE && <LocalBillingSwitch access={access} />}{/* DEV-LOCAL-MODE */}
    </div>
  );
}

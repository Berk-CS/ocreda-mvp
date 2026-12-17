/**
 * DEV-LOCAL-MODE: a stand-in for Stripe, so the billing screens can be used
 * with no Stripe and no Supabase. The fake account's plan lives in this
 * browser; the pages in app/local-billing play Stripe's checkout and billing
 * portal. No card is ever read or charged.
 */

import type { BillingAccess, BillingPlan, PlanInterval } from '@/lib/billing';
import { PUBLIC_PLANS } from '@/lib/pricing';

export const LOCAL_BILLING_STATUSES = [
  { id: 'trial', label: 'Free trial', hint: '21 days left. Everything works.' },
  { id: 'trial_last_days', label: 'Trial, 2 days left', hint: 'Everything works.' },
  { id: 'ended', label: 'Trial ended', hint: 'AI features stop and the plans show. Notes stay open.' },
  { id: 'subscribed', label: 'Subscribed', hint: 'Paying. Everything works.' },
  { id: 'subscribed_in_trial', label: 'Subscribed during trial', hint: 'Chose a plan early. First payment when the trial ends.' },
  { id: 'past_due', label: 'Payment failed', hint: 'A renewal failed and Stripe is retrying. Everything still works.' },
  { id: 'canceling', label: 'Canceled, still active', hint: 'Canceled, but paid until the end of the period.' },
  { id: 'expired', label: 'Subscription expired', hint: 'The paid period is over. AI features stop and the plans show.' },
] as const;
export type LocalBillingStatus = typeof LOCAL_BILLING_STATUSES[number]['id'];

interface LocalBilling {
  status: LocalBillingStatus;
  interval: PlanInterval;
  /** A finished checkout counts from here, like Stripe's webhook landing a moment later. */
  activeFrom?: number;
  /** What the account was before that checkout. */
  before?: LocalBillingStatus;
}

const KEY = 'ocreda-billing-preview';
const WEBHOOK_DELAY_MS = 2500;
const DAY = 86_400_000;

export const LOCAL_PLANS: BillingPlan[] = PUBLIC_PLANS;

export function readLocalBilling(): LocalBilling {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<LocalBilling> | null;
    if (saved && LOCAL_BILLING_STATUSES.some((item) => item.id === saved.status)) {
      const billing = { ...saved, interval: saved.interval === 'year' ? 'year' : 'month' } as LocalBilling;
      if (billing.activeFrom && Date.now() < billing.activeFrom) return { ...billing, status: billing.before ?? 'ended' };
      return billing;
    }
  } catch { /* nothing saved, or an older format */ }
  return { status: 'trial', interval: 'month' };
}

function save(billing: LocalBilling): void {
  try { localStorage.setItem(KEY, JSON.stringify(billing)); } catch { /* storage off: nothing to keep */ }
}

export function setLocalBillingStatus(status: LocalBillingStatus): void {
  save({ status, interval: readLocalBilling().interval });
}

export function completeLocalCheckout(interval: PlanInterval): void {
  const before = readLocalBilling().status;
  const inTrial = before === 'trial' || before === 'trial_last_days';
  save({ status: inTrial ? 'subscribed_in_trial' : 'subscribed', interval, before, activeFrom: Date.now() + WEBHOOK_DELAY_MS });
}

/** The same answer public.billing_access() gives for each status. */
export function localBillingAccess(): BillingAccess {
  const { status, interval } = readLocalBilling();
  const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
  const nextBill = at(interval === 'year' ? 365 : 30);
  const base: BillingAccess = {
    hasAccess: true, reason: 'trial', trialEndsAt: at(-40), status: 'none',
    planInterval: null, currentPeriodEnd: null, cancelAtPeriodEnd: false,
  };
  switch (status) {
    case 'trial': return { ...base, trialEndsAt: at(21) };
    case 'trial_last_days': return { ...base, trialEndsAt: at(2) };
    case 'ended': return { ...base, hasAccess: false, reason: 'ended', trialEndsAt: at(-3) };
    case 'subscribed': return { ...base, reason: 'subscribed', status: 'active', planInterval: interval, currentPeriodEnd: nextBill };
    case 'subscribed_in_trial': return { ...base, reason: 'subscribed', status: 'trialing', planInterval: interval, currentPeriodEnd: at(21), trialEndsAt: at(21) };
    case 'canceling': return { ...base, reason: 'subscribed', status: 'active', planInterval: interval, currentPeriodEnd: nextBill, cancelAtPeriodEnd: true };
    case 'past_due': return { ...base, reason: 'past_due', status: 'past_due', planInterval: interval, currentPeriodEnd: nextBill };
    case 'expired': return { ...base, hasAccess: false, reason: 'ended', status: 'canceled', planInterval: interval, currentPeriodEnd: at(-1) };
  }
}

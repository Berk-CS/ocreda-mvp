'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { IS_LOCAL_MODE } from '@/dev/local-mode';  // DEV-LOCAL-MODE
import { LOCAL_PLANS, localBillingAccess } from '@/dev/local-billing';  // DEV-LOCAL-MODE

/**
 * Subscriptions: 30 days free, then a Stripe subscription for the AI features.
 * Notes are never locked. The server decides access (public.billing_access()
 * and the check in every AI Edge Function); this file only shows it.
 *
 * In local mode there is no Stripe: dev/local-billing.ts stands in for it, and
 * the profile page has a switch for the fake account's status.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** Admins get no reason of their own: they pay like everyone else (Dec 17). */
export type BillingReason = 'not_launched' | 'subscribed' | 'past_due' | 'trial' | 'ended';
export type PlanInterval = 'month' | 'year';

export interface BillingAccess {
  hasAccess: boolean;
  reason: BillingReason;
  trialEndsAt: string | null;
  status: string;
  planInterval: PlanInterval | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface BillingPlan {
  interval: PlanInterval;
  /** In the currency's smallest unit, as Stripe gives it (cents). */
  amount: number;
  currency: string;
}

/** Thrown by an AI request the server refused: the trial is over and there is no active subscription. */
export class SubscriptionRequiredError extends Error {
  constructor(message = 'You need a subscription to keep using AI search and insights.') {
    super(message);
    this.name = 'SubscriptionRequiredError';
  }
}

const CHANGE_EVENT = 'ocreda-billing-change';

/** Tells every screen to read access again (after a refusal, or a status change in local mode). */
export function notifyBillingChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
}

// ---------------------------------------------------------------- reading access

/** Everyone has access until the billing migration is deployed and launched. */
const OPEN_ACCESS: BillingAccess = {
  hasAccess: true, reason: 'not_launched', trialEndsAt: null, status: 'none',
  planInterval: null, currentPeriodEnd: null, cancelAtPeriodEnd: false,
};

export async function getBillingAccess(): Promise<BillingAccess> {
  if (IS_LOCAL_MODE) return localBillingAccess();  // DEV-LOCAL-MODE
  const { data, error } = await supabase.rpc('billing_access');
  // Not deployed yet, or no session: the server would let the request through too.
  if (error) return OPEN_ACCESS;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  if (!row) return OPEN_ACCESS;
  return {
    hasAccess: row.has_access !== false,
    reason: (row.reason as BillingReason) ?? 'not_launched',
    trialEndsAt: (row.trial_ends_at as string | null) ?? null,
    status: (row.status as string) ?? 'none',
    planInterval: row.plan_interval === 'month' || row.plan_interval === 'year' ? row.plan_interval : null,
    currentPeriodEnd: (row.current_period_end as string | null) ?? null,
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
  };
}

/** The signed-in person's access, read again whenever it may have changed. null while loading. */
export function useBillingAccess(userId: string | null | undefined): BillingAccess | null {
  const [access, setAccess] = useState<BillingAccess | null>(null);
  useEffect(() => {
    if (!userId) { setAccess(null); return; }
    let active = true;
    const load = () => { void getBillingAccess().then((value) => { if (active) setAccess(value); }); };
    load();
    window.addEventListener(CHANGE_EVENT, load);
    // Coming back from Stripe in another tab, or a trial that ran out while the app was open.
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.removeEventListener(CHANGE_EVENT, load);
      window.removeEventListener('focus', load);
    };
  }, [userId]);
  return access;
}

// ---------------------------------------------------------------- Stripe

async function callBilling(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in again to continue.');
  let response: Response;
  try {
    response = await fetch(`${SUPABASE_URL}/functions/v1/billing`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("We couldn't reach billing. Please try again.");
  }
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) {
    throw new Error(typeof payload?.error === 'string' ? payload.error : 'Something went wrong with billing. Please try again.');
  }
  return payload ?? {};
}

export async function getPlans(): Promise<BillingPlan[]> {
  if (IS_LOCAL_MODE) return LOCAL_PLANS;  // DEV-LOCAL-MODE
  const payload = await callBilling({ action: 'prices' });
  return Array.isArray(payload.plans) ? payload.plans as BillingPlan[] : [];
}

/** Sends the browser to Stripe Checkout for the chosen plan. */
export async function startCheckout(interval: PlanInterval): Promise<void> {
  if (IS_LOCAL_MODE) { window.location.assign(`/local-billing/checkout?interval=${interval}`); return; }  // DEV-LOCAL-MODE
  const payload = await callBilling({ action: 'checkout', interval });
  if (typeof payload.url !== 'string') throw new Error('Something went wrong with billing. Please try again.');
  window.location.assign(payload.url);
}

/** Sends the browser to the Stripe billing portal: cancel, change card, invoices. */
/** Stripe's billing portal; `flow` opens it straight on changing or canceling the plan. */
export async function openBillingPortal(flow?: 'update' | 'cancel'): Promise<void> {
  if (IS_LOCAL_MODE) { window.location.assign('/local-billing/portal'); return; }  // DEV-LOCAL-MODE
  const payload = await callBilling(flow ? { action: 'portal', flow } : { action: 'portal' });
  if (typeof payload.url !== 'string') throw new Error('Something went wrong with billing. Please try again.');
  window.location.assign(payload.url);
}

// ---------------------------------------------------------------- admin testing

/** 'admin' stops testing (the database's word for it; admins get no free access). */
export type TestStatus = 'trial' | 'ended' | 'admin';

/** Whether this account may try the subscription before launch (admins only). */
export async function canTestBilling(): Promise<boolean> {
  if (IS_LOCAL_MODE) return false;  // DEV-LOCAL-MODE
  const { data, error } = await supabase.rpc('billing_can_test');
  return !error && data === true;
}

/** Sets the admin's own test status, canceling any test subscription they have. */
export async function setTestStatus(status: TestStatus): Promise<void> {
  try {
    await callBilling({ action: 'test_status', status });
  } finally {
    notifyBillingChanged();
  }
}

export function formatPrice(plan: BillingPlan): string {
  const value = plan.amount / 100;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: plan.currency.toUpperCase(),
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

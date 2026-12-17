'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Loader as Loader2 } from 'lucide-react';
import { BillingPlan, formatPrice, getPlans, PlanInterval, startCheckout } from '@/lib/billing';
import PlanComparison from '@/components/PlanComparison';
import { yearlySavings } from '@/lib/pricing';

/**
 * Shown where an AI feature would be once the free trial or subscription is over: one choice
 * of plan and one button to Stripe Checkout. Notes stay open; this only
 * replaces AI search and insight cards.
 */
export default function Paywall({ compact = false, lapsed = false, trialEndsAt = null }: {
  /** In the profile's Plan box. Otherwise it sits in the note's panel, which is light in every theme. */
  compact?: boolean;
  /** They had a subscription and it ended, rather than only the free trial. */
  lapsed?: boolean;
  /** Subscribing during the free trial: nothing is charged until this day. */
  trialEndsAt?: string | null;
}) {
  const firstCharge = trialEndsAt ? format(new Date(trialEndsAt), 'MMM d, yyyy') : null;
  const [plans, setPlans] = useState<BillingPlan[] | null>(null);
  const [interval, setPlanInterval] = useState<PlanInterval>('year');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getPlans()
      .then((found) => {
        if (!active) return;
        setPlans(found);
        if (!found.some((plan) => plan.interval === 'year') && found[0]) setPlanInterval(found[0].interval);
      })
      .catch(() => { if (active) setPlans([]); });
    return () => { active = false; };
  }, []);

  const monthly = plans?.find((plan) => plan.interval === 'month');
  const yearly = plans?.find((plan) => plan.interval === 'year');
  const chosen = interval === 'year' ? yearly : monthly;
  const savings = yearlySavings(monthly, yearly);

  const subscribe = async () => {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      await startCheckout(chosen.interval);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Subscribe" className={`w-full text-left text-foreground ${compact ? '' : 'light max-w-[480px] pb-6 pt-2'}`}>
      <h2 className="text-xl font-semibold tracking-tight">{firstCharge ? 'Choose a plan' : lapsed ? 'Your subscription has ended' : 'Your free trial has ended'}</h2>
      {firstCharge && <p className="mt-1.5 text-sm text-muted-foreground">Your free trial keeps going. You won&apos;t be charged until {firstCharge}.</p>}
      <div className="mt-5"><PlanComparison /></div>

      {plans === null ? (
        <div className="mt-6 h-[97px] w-full animate-pulse rounded-[10px] bg-muted" />
      ) : plans.length === 0 ? (
        <p className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">Subscriptions aren&apos;t available right now. Please try again later.</p>
      ) : (
        <>
          <fieldset className="mt-6 w-full min-w-0 divide-y divide-border overflow-hidden rounded-[10px] border border-border">
            <legend className="sr-only">Choose a plan</legend>
            {[yearly, monthly].filter((plan): plan is BillingPlan => Boolean(plan)).map((plan) => (
              <label key={plan.interval} className={`flex cursor-pointer items-center gap-3 px-4 py-3.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-[#487BE9] ${plan.interval === interval ? 'bg-[#487BE9]/[0.07]' : 'hover:bg-foreground/[0.03]'}`}>
                <input
                  type="radio"
                  name="billing-plan"
                  value={plan.interval}
                  checked={plan.interval === interval}
                  onChange={() => setPlanInterval(plan.interval)}
                  className="h-4 w-4 shrink-0 accent-[#487BE9] outline-none"
                />
                <span className="flex flex-1 flex-col">
                  <span className="flex flex-wrap items-center gap-2 text-[15px] font-medium">{plan.interval === 'year' ? 'Yearly' : 'Monthly'}{plan.interval === 'year' && savings && <span className="rounded-full bg-[#e7f6ec] px-2 py-0.5 text-[12px] font-semibold text-[#1f7a43]">{savings.label}</span>}</span>
                  {plan.interval === 'year' && savings && <span className="text-[13px] text-muted-foreground">{formatPrice({ ...plan, amount: savings.perMonth })} a month, billed yearly</span>}
                </span>
                <span className="shrink-0 whitespace-nowrap text-[15px] tabular-nums"><span className="font-semibold">{formatPrice(plan)}</span><span className="text-muted-foreground"> / {plan.interval}</span></span>
              </label>
            ))}
          </fieldset>

          <button
            type="button"
            onClick={() => void subscribe()}
            disabled={busy || !chosen}
            className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#487BE9] px-4 text-[15px] font-medium text-white hover:bg-[#3d6ed7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#487BE9] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {lapsed ? 'Subscribe again' : 'Subscribe'}
          </button>
          {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">{chosen?.interval === 'year' && savings && yearly ? `${formatPrice({ ...yearly, amount: savings.saved })} less than paying monthly. ` : ''}{firstCharge ? `First payment ${firstCharge}, then renews every ${chosen?.interval ?? interval}.` : `Renews every ${chosen?.interval ?? interval}.`} Cancel any time.</p>
        </>
      )}
    </section>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { Loader as Loader2 } from 'lucide-react';
import { BillingPlan, formatPrice, getPlans, PlanInterval, startCheckout } from '@/lib/billing';

/** What stops without a plan. List only what people can actually open in the app. */
const INCLUDED = [
  { title: 'Related notes', detail: 'The older notes that matter to the one you’re writing.' },
  { title: 'Insights', detail: 'Where your notes answer, help or contradict each other.' },
  { title: 'PDF and image import', detail: 'The text inside them, turned into notes.' },
];

/**
 * Shown where an AI feature would be once the free trial or subscription is over: one choice
 * of plan and one button to Stripe Checkout. Notes stay open; this only
 * replaces related notes and insight cards.
 */
export default function Paywall({ compact = false, lapsed = false }: {
  /** In the profile's Plan box. Otherwise it sits in the note's panel, which is light in every theme. */
  compact?: boolean;
  /** They had a subscription and it ended, rather than only the free trial. */
  lapsed?: boolean;
}) {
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
  // What a year saves against paying monthly, shown only when both exist.
  const saving = monthly && yearly && monthly.currency === yearly.currency
    ? monthly.amount * 12 - yearly.amount : 0;
  const perMonth = (plan: BillingPlan) => formatPrice({ ...plan, amount: plan.interval === 'year' ? Math.round(plan.amount / 12) : plan.amount });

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
      <h2 className="text-xl font-semibold tracking-tight">{lapsed ? 'Your subscription has ended' : 'Your free trial has ended'}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
        You can still read and write all your notes. {lapsed ? 'Subscribe again' : 'Subscribe'} to get these back:
      </p>

      <dl className="mt-5 space-y-3 text-sm leading-relaxed">
        {INCLUDED.map((item) => (
          <div key={item.title} className="sm:flex sm:gap-4">
            <dt className="shrink-0 font-medium sm:w-40">{item.title}</dt>
            <dd className="text-muted-foreground">{item.detail}</dd>
          </div>
        ))}
      </dl>

      {plans === null ? (
        <div className="mt-6 h-[133px] w-full animate-pulse rounded-[10px] bg-muted" />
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
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{plan.interval === 'year' ? 'Yearly' : 'Monthly'}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {plan.interval === 'year' ? `${formatPrice(plan)} billed once a year` : 'Billed every month'}
                    {plan.interval === 'year' && saving > 0 && `, saves ${formatPrice({ ...plan, amount: saving })}`}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums"><span className="text-lg font-semibold">{perMonth(plan)}</span><span className="text-[13px] text-muted-foreground"> / month</span></span>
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
            {chosen ? `Subscribe for ${formatPrice(chosen)} a ${chosen.interval}` : 'Subscribe'}
          </button>
          {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">Renews every {chosen?.interval ?? interval} until you cancel, which you can do any time in your profile. Payments are handled by Stripe.</p>
        </>
      )}
    </section>
  );
}

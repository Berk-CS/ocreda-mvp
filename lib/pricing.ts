import type { BillingPlan } from './billing';

/**
 * What the public pricing page says. Stripe charges its own prices, and the
 * in-app plan choice reads them from there, so when a price changes in Stripe
 * change it here too. Amounts are in cents.
 */
export const PUBLIC_PLANS: BillingPlan[] = [
  { interval: 'month', amount: 2000, currency: 'usd' },
  { interval: 'year', amount: 20000, currency: 'usd' },
];

export const TRIAL_DAYS = 30;

/**
 * What paying yearly saves against twelve monthly payments, to steer people
 * to the yearly plan (Dec 17). Null when there is nothing to show: a plan
 * missing, different currencies, or no saving. `label` is "2 months free"
 * when the saving is a whole number of months, else "Save 16%" (rounded
 * down, so it never overstates).
 */
export function yearlySavings(monthly?: BillingPlan, yearly?: BillingPlan): { saved: number; perMonth: number; label: string } | null {
  if (!monthly || !yearly || monthly.currency.toLowerCase() !== yearly.currency.toLowerCase()) return null;
  const saved = monthly.amount * 12 - yearly.amount;
  if (saved <= 0) return null;
  const months = saved / monthly.amount;
  const label = Number.isInteger(months) ? `${months} month${months === 1 ? '' : 's'} free` : `Save ${Math.floor((saved / (monthly.amount * 12)) * 100)}%`;
  return { saved, perMonth: Math.round(yearly.amount / 12), label };
}

/** Free against Paid, on the pricing page and where people subscribe. List only what the app really does. */
export const PLAN_COMPARISON = [
  { feature: 'Write notes', free: true },
  { feature: 'Search notes', free: true },
  { feature: 'AI search', free: false },
  { feature: 'Insights', free: false },
  { feature: 'Import PDFs and images', free: false },
];

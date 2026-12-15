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

/** Free against Paid, on the pricing page and where people subscribe. List only what the app really does. */
export const PLAN_COMPARISON = [
  { feature: 'Write notes', free: true },
  { feature: 'Search notes', free: true },
  { feature: 'AI search', free: false },
  { feature: 'Insights', free: false },
  { feature: 'Import PDFs and images', free: false },
];

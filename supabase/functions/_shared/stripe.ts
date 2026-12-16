import Stripe from "npm:stripe@17";
import { createClient } from "npm:@supabase/supabase-js@2";

/**
 * Stripe for the `billing` and `stripe-webhook` functions.
 *
 * Secrets (supabase secrets set ...), with test values in a test project and
 * live values in production, never mixed:
 *   STRIPE_SECRET_KEY        sk_test_… or sk_live_…
 *   STRIPE_WEBHOOK_SECRET    whsec_…, shown when the webhook endpoint is added
 *   STRIPE_PRICE_MONTHLY     price_… for the monthly plan
 *   STRIPE_PRICE_YEARLY      price_… for the yearly plan
 *   APP_URL                  where Checkout and the billing portal send people
 *                            back, e.g. https://app.example.com (no trailing /)
 */

export type PlanInterval = "month" | "year";

/** A secret that isn't set in Supabase (Edge Functions → Secrets). Its name is not itself secret. */
export class MissingSecretError extends Error {
  constructor(readonly secret: string) {
    super(`Billing isn't set up: the ${secret} secret is missing in Supabase.`);
  }
}

export function stripeClient(): Stripe {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new MissingSecretError("STRIPE_SECRET_KEY");
  return new Stripe(key, { httpClient: Stripe.createFetchHttpClient() });
}

/** Stripe's test mode, where only made-up cards work and no money moves. */
export function isTestMode(): boolean {
  return /^(sk|rk)_test_/.test(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
}

export function priceIds(): Record<PlanInterval, string | undefined> {
  return {
    month: Deno.env.get("STRIPE_PRICE_MONTHLY") || undefined,
    year: Deno.env.get("STRIPE_PRICE_YEARLY") || undefined,
  };
}

export function serviceClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
}

/** The statuses that give access (see public.billing_access()). */
const ACCESS_STATUSES = new Set(["active", "trialing", "past_due"]);

const KNOWN_STATUSES = new Set([
  "active", "trialing", "past_due", "canceled", "unpaid",
  "incomplete", "incomplete_expired", "paused",
]);

/**
 * Writes a subscription's current state to the person's billing row. Always
 * from the subscription as Stripe has it now, never from the event alone, so
 * events arriving out of order still leave the right state.
 *
 * Someone who canceled and came back has two subscriptions. A late event about
 * the old one must not end the new one, so a subscription without access only
 * changes the row it is already on.
 */
export async function saveSubscription(userId: string, subscription: Stripe.Subscription): Promise<void> {
  const item = subscription.items.data[0];
  const interval = item?.price?.recurring?.interval;
  // Newer API versions keep the period on the item, older ones on the subscription.
  const periodEnd = (item as unknown as { current_period_end?: number })?.current_period_end ??
    (subscription as unknown as { current_period_end?: number }).current_period_end ?? null;
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

  const service = serviceClient();
  if (!ACCESS_STATUSES.has(subscription.status)) {
    const { data: row, error: readError } = await service.from("billing_customers")
      .select("stripe_subscription_id").eq("user_id", userId).maybeSingle();
    if (readError) throw new Error(`Could not read the billing row: ${readError.message}`);
    if (row && row.stripe_subscription_id !== subscription.id) return;
  }

  const { error } = await service.from("billing_customers").upsert({
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
    status: KNOWN_STATUSES.has(subscription.status) ? subscription.status : "canceled",
    price_id: item?.price?.id ?? null,
    plan_interval: interval === "month" || interval === "year" ? interval : null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  // 23503: the account was deleted, which is what ended the subscription.
  // Nothing is left to update, and an error would make Stripe resend it for days.
  if (error?.code === "23503") return;
  if (error) throw new Error(`Could not save the subscription: ${error.message}`);
}

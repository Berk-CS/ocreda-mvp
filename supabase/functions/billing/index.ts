import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authenticateRequest, isAuthenticationError } from "../_shared/auth.ts";
import { corsHeaders } from "../_shared/gemini.ts";
import { type PlanInterval, priceIds, serviceClient, stripeClient } from "../_shared/stripe.ts";

/**
 * Billing actions for the signed-in person. Secrets: see _shared/stripe.ts.
 *
 *   { action: "prices" }                  the two plans' amounts, for the paywall
 *   { action: "checkout", interval }      a Stripe Checkout page to subscribe
 *   { action: "portal" }                  the Stripe billing portal, to cancel,
 *                                         change card or see invoices
 *
 * The account always comes from the verified login. The webhook, not this
 * function, marks someone as subscribed, once Stripe confirms the payment.
 */

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function appUrl(): string {
  const url = Deno.env.get("APP_URL")?.replace(/\/+$/, "");
  if (!url) throw new Error("BILLING_NOT_CONFIGURED");
  return url;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { user } = await authenticateRequest(req);
    const body = await req.json().catch(() => ({})) as { action?: string; interval?: string };
    const stripe = stripeClient();
    const prices = priceIds();

    if (body.action === "prices") {
      const plans: Array<{ interval: PlanInterval; amount: number; currency: string }> = [];
      for (const interval of ["month", "year"] as const) {
        const id = prices[interval];
        if (!id) continue;
        const price = await stripe.prices.retrieve(id);
        if (price.unit_amount != null) plans.push({ interval, amount: price.unit_amount, currency: price.currency });
      }
      return json({ plans });
    }

    const service = serviceClient();
    const { data: row, error: rowError } = await service.from("billing_customers")
      .select("stripe_customer_id, status").eq("user_id", user.id).maybeSingle();
    // Without this, a failed read looks like "no subscription" and could sell a second one.
    if (rowError) throw new Error(`Could not read the billing row: ${rowError.message}`);

    if (body.action === "portal") {
      if (!row?.stripe_customer_id) return json({ error: "You don't have a subscription yet." }, 400);
      const session = await stripe.billingPortal.sessions.create({
        customer: row.stripe_customer_id,
        return_url: `${appUrl()}/profile`,
      });
      return json({ url: session.url });
    }

    if (body.action === "checkout") {
      const interval = body.interval === "year" ? "year" : body.interval === "month" ? "month" : null;
      const price = interval ? prices[interval] : undefined;
      if (!interval || !price) return json({ error: "Choose the monthly or the yearly plan." }, 400);

      // Already paying: send them to manage the plan they have instead of a second one.
      if (row && ["active", "trialing", "past_due"].includes(row.status) && row.stripe_customer_id) {
        const session = await stripe.billingPortal.sessions.create({
          customer: row.stripe_customer_id,
          return_url: `${appUrl()}/profile`,
        });
        return json({ url: session.url });
      }

      // Nobody can buy before launch: until then the keys may be Stripe's test
      // ones, where a made-up card would count as a real subscription.
      const { data: settings, error: settingsError } = await service.from("billing_settings")
        .select("launched_at").eq("id", true).maybeSingle();
      if (settingsError) throw new Error(`Could not read the billing settings: ${settingsError.message}`);
      if (!settings?.launched_at || new Date(settings.launched_at).getTime() > Date.now()) {
        return json({ error: "Subscriptions aren't available yet.", code: "billing_not_launched" }, 403);
      }

      let customerId = row?.stripe_customer_id as string | undefined;
      if (!customerId) {
        const customer = await stripe.customers.create({
          email: user.email ?? undefined,
          metadata: { user_id: user.id },
        });
        customerId = customer.id;
        const { error } = await service.from("billing_customers").upsert(
          { user_id: user.id, stripe_customer_id: customerId, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        );
        if (error) throw new Error(`Could not save the Stripe customer: ${error.message}`);
      }

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        client_reference_id: user.id,
        line_items: [{ price, quantity: 1 }],
        // No Stripe trial: the 30 free days happen in the app, before Checkout.
        subscription_data: { metadata: { user_id: user.id } },
        allow_promotion_codes: true,
        success_url: `${appUrl()}/profile?billing=success`,
        cancel_url: `${appUrl()}/profile?billing=canceled`,
      });
      return json({ url: session.url });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    if (isAuthenticationError(error)) return json({ error: "Sign in again to continue." }, 401);
    if (error instanceof Error && error.message === "BILLING_NOT_CONFIGURED") {
      return json({ error: "Subscriptions aren't available yet.", code: "billing_not_configured" }, 503);
    }
    console.error(JSON.stringify({ event: "billing_failed", message: error instanceof Error ? error.message : String(error) }));
    return json({ error: "Something went wrong with billing. Please try again." }, 500);
  }
});

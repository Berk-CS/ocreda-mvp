import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authenticateRequest, isAuthenticationError, type UntypedSupabaseClient } from "../_shared/auth.ts";
import { corsHeaders } from "../_shared/gemini.ts";
import { isTestMode, MissingSecretError, type PlanInterval, priceIds, serviceClient, stripeClient } from "../_shared/stripe.ts";

/**
 * Billing actions for the signed-in person. Secrets: see _shared/stripe.ts.
 *
 *   { action: "prices" }                  the two plans' amounts, for the paywall
 *   { action: "checkout", interval }      a Stripe Checkout page to subscribe
 *   { action: "portal" }                  the Stripe billing portal, to cancel,
 *                                         change card or see invoices
 *   { action: "test_status", status }     admins, before launch, with Stripe's test
 *                                         keys: put their own account in "trial" or
 *                                         "ended", or back to "admin"
 *
 * The account always comes from the verified login. The webhook, not this
 * function, marks someone as subscribed, once Stripe confirms the payment.
 */

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function appUrl(): string {
  const url = Deno.env.get("APP_URL")?.replace(/\/+$/, "");
  if (!url) throw new MissingSecretError("APP_URL");
  return url;
}

/** An admin who chose a test status: before launch, only they can be in a trial or past it. */
async function isTesting(userClient: UntypedSupabaseClient): Promise<boolean> {
  const { data: canTest, error: canTestError } = await userClient.rpc("billing_can_test");
  if (canTestError || canTest !== true) return false;
  const { data, error } = await userClient.rpc("billing_access");
  const access = Array.isArray(data) ? data[0] : data;
  return !error && (access?.reason === "trial" || access?.reason === "ended");
}

/** Why checkout is closed before launch, said plainly to an admin trying it out. */
async function notLaunchedReason(userClient: UntypedSupabaseClient): Promise<string> {
  const { data: canTest } = await userClient.rpc("billing_can_test");
  if (canTest !== true) return "Subscriptions aren't available yet.";
  if (!isTestMode()) return "Testing needs Stripe's test keys: STRIPE_SECRET_KEY in Supabase should start with sk_test_.";
  return "Pick “Trial ended” under Test the subscription on your profile first.";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const { user, userClient } = await authenticateRequest(req);
    const body = await req.json().catch(() => ({})) as { action?: string; interval?: string; status?: string; flow?: string };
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
      .select("stripe_customer_id, stripe_subscription_id, status").eq("user_id", user.id).maybeSingle();
    // Without this, a failed read looks like "no subscription" and could sell a second one.
    if (rowError) throw new Error(`Could not read the billing row: ${rowError.message}`);

    if (body.action === "test_status") {
      if (!["trial", "ended", "admin"].includes(body.status ?? "")) return json({ error: "Choose a status to test." }, 400);
      // It cancels the person's subscription, so never with live keys.
      if (!isTestMode()) return json({ error: "Testing needs Stripe's test keys (sk_test_…)." }, 403);
      // As the signed-in person: the database refuses anyone who is not an admin.
      const { error: testError } = await userClient.rpc("set_billing_admin_test", { new_status: body.status });
      if (testError?.code === "42501") return json({ error: "Only admins can test billing, and only before launch." }, 403);
      if (testError) throw new Error(`Could not set the test status: ${testError.message}`);

      // Start clean: an active subscription would win over the status just chosen.
      if (row?.stripe_customer_id) {
        let customerId: string | null = row.stripe_customer_id;
        try {
          const { data: open } = await stripe.subscriptions.list({ customer: row.stripe_customer_id });
          for (const subscription of open) {
            if (["canceled", "incomplete_expired"].includes(subscription.status)) continue;
            await stripe.subscriptions.cancel(subscription.id);
          }
        } catch (error) {
          // The customer belongs to another Stripe account or was deleted there.
          if ((error as { code?: string })?.code !== "resource_missing") throw error;
          customerId = null;
        }
        const { error: resetError } = await service.from("billing_customers").update({
          stripe_customer_id: customerId, stripe_subscription_id: null, status: "none", price_id: null,
          plan_interval: null, current_period_end: null, cancel_at_period_end: false, updated_at: new Date().toISOString(),
        }).eq("user_id", user.id);
        if (resetError) throw new Error(`Could not reset the billing row: ${resetError.message}`);
      }
      return json({ ok: true });
    }

    if (body.action === "portal") {
      if (!row?.stripe_customer_id) return json({ error: "You don't have a subscription yet." }, 400);
      const returnUrl = `${appUrl()}/profile`;
      // "Change plan" and "Cancel plan" open the portal straight on that step (Dec 17).
      const subscription = row.stripe_subscription_id as string | null;
      if (subscription && (body.flow === "update" || body.flow === "cancel")) {
        try {
          const session = await stripe.billingPortal.sessions.create({
            customer: row.stripe_customer_id,
            return_url: returnUrl,
            flow_data: body.flow === "cancel"
              ? { type: "subscription_cancel", subscription_cancel: { subscription }, after_completion: { type: "redirect", redirect: { return_url: returnUrl } } }
              : { type: "subscription_update", subscription_update: { subscription } },
          });
          return json({ url: session.url });
        } catch (err) {
          // That step is off in the portal's settings, or the subscription is
          // already canceled: the portal's home page still does the job.
          console.error(JSON.stringify({ event: "portal_flow_failed", flow: body.flow, message: err instanceof Error ? err.message : String(err) }));
        }
      }
      const session = await stripe.billingPortal.sessions.create({
        customer: row.stripe_customer_id,
        return_url: returnUrl,
      });
      return json({ url: session.url });
    }

    if (body.action === "checkout") {
      const interval = body.interval === "year" ? "year" : body.interval === "month" ? "month" : null;
      const price = interval ? prices[interval] : undefined;
      if (!interval) return json({ error: "Choose the monthly or the yearly plan." }, 400);
      if (!price) throw new MissingSecretError(interval === "year" ? "STRIPE_PRICE_YEARLY" : "STRIPE_PRICE_MONTHLY");
      appUrl(); // Checked now, so a missing APP_URL is named before anything is created in Stripe.

      // Already paying: send them to manage the plan they have instead of a second one.
      if (row && ["active", "trialing", "past_due"].includes(row.status) && row.stripe_customer_id) {
        const session = await stripe.billingPortal.sessions.create({
          customer: row.stripe_customer_id,
          return_url: `${appUrl()}/profile`,
        });
        return json({ url: session.url });
      }

      // Nobody can buy before launch: until then the keys may be Stripe's test
      // ones, where a made-up card would count as a real subscription. The
      // exception is an admin who is testing exactly that.
      const { data: settings, error: settingsError } = await service.from("billing_settings")
        .select("launched_at").eq("id", true).maybeSingle();
      if (settingsError) throw new Error(`Could not read the billing settings: ${settingsError.message}`);
      const launched = settings?.launched_at && new Date(settings.launched_at).getTime() <= Date.now();
      if (!launched && !(isTestMode() && await isTesting(userClient))) {
        return json({ error: await notLaunchedReason(userClient), code: "billing_not_launched" }, 403);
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

      // Subscribing during the free trial keeps the rest of it (Dec 17): Stripe
      // starts the subscription as a trial and first charges the day the app's
      // trial ends. Stripe's Checkout needs that day at least 48 hours away, so
      // in the trial's last two days the first charge moves to 48 hours from now.
      const { data: accessData } = await userClient.rpc("billing_access");
      const access = Array.isArray(accessData) ? accessData[0] : accessData;
      const trialEndsAt = access?.reason === "trial" && access.trial_ends_at ? new Date(access.trial_ends_at).getTime() : 0;
      const trialEnd = trialEndsAt > Date.now()
        ? Math.ceil(Math.max(trialEndsAt, Date.now() + 49 * 3_600_000) / 1000)
        : undefined;

      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        customer: customerId,
        client_reference_id: user.id,
        line_items: [{ price, quantity: 1 }],
        // After the trial: charged now. During it: charged when it ends.
        subscription_data: { metadata: { user_id: user.id }, ...(trialEnd ? { trial_end: trialEnd } : {}) },
        allow_promotion_codes: true,
        success_url: `${appUrl()}/profile?billing=success`,
        cancel_url: `${appUrl()}/profile?billing=canceled`,
      });
      return json({ url: session.url });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    if (isAuthenticationError(error)) return json({ error: "Sign in again to continue." }, 401);
    if (error instanceof MissingSecretError) {
      console.error(JSON.stringify({ event: "billing_missing_secret", secret: error.secret }));
      return json({ error: error.message, code: "billing_not_configured" }, 503);
    }
    // In test mode only admins get this far, so Stripe's own words help them
    // (a wrong price id, a customer from another Stripe account).
    const stripeMessage = (error as { type?: string; message?: string })?.type?.startsWith("Stripe") ? (error as Error).message : null;
    if (stripeMessage && isTestMode()) {
      console.error(JSON.stringify({ event: "billing_stripe_error", message: stripeMessage }));
      return json({ error: `Stripe refused it: ${stripeMessage}`, code: "stripe_error" }, 502);
    }
    console.error(JSON.stringify({ event: "billing_failed", message: error instanceof Error ? error.message : String(error) }));
    return json({ error: "Something went wrong with billing. Please try again." }, 500);
  }
});

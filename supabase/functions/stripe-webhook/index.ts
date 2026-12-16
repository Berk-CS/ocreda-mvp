import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Stripe from "npm:stripe@17";
import { saveSubscription, serviceClient, stripeClient } from "../_shared/stripe.ts";

/**
 * Stripe's webhook. Stripe calls it, not the app, so it is deployed without the
 * Supabase sign-in check (verify_jwt = false in supabase/config.toml); the
 * Stripe signature is what proves a request is real.
 *
 * Add the endpoint in the Stripe Dashboard (Developers → Webhooks) with:
 *   checkout.session.completed
 *   customer.subscription.created / updated / deleted
 *   invoice.payment_failed / invoice.paid
 * and store its signing secret as STRIPE_WEBHOOK_SECRET.
 *
 * Every event re-reads the subscription from Stripe and saves that, so the
 * order events arrive in does not matter. Stripe moves a subscription to
 * past_due when a renewal fails, keeps retrying, and cancels it after the
 * last retry (if the Dashboard is set to): those status changes are what turn
 * access off. An event id is handled once.
 */

const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const secret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
  const signature = req.headers.get("Stripe-Signature");
  if (!secret) return new Response("The STRIPE_WEBHOOK_SECRET secret is missing in Supabase.", { status: 500 });
  if (!signature) return new Response("Missing signature", { status: 400 });

  const stripe = stripeClient();
  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(payload, signature, secret, undefined, cryptoProvider);
  } catch {
    // Usually STRIPE_WEBHOOK_SECRET is from another endpoint, or from live mode instead of test.
    return new Response("Invalid signature: check that STRIPE_WEBHOOK_SECRET is this endpoint's signing secret.", { status: 400 });
  }

  const service = serviceClient();
  const { data: seen } = await service.from("billing_events").select("id").eq("id", event.id).maybeSingle();
  if (seen) return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });

  try {
    const subscriptionId = subscriptionIdOf(event);
    if (subscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      const userId = await userIdFor(event, subscription);
      if (userId) {
        await saveSubscription(userId, subscription);
      } else {
        console.error(JSON.stringify({ event: "stripe_webhook_unknown_user", type: event.type, id: event.id }));
      }
    }
    // Recorded only once handled, so a failure is retried by Stripe.
    const { error: recordError } = await service.from("billing_events").insert({ id: event.id, type: event.type });
    // 23505: the same event arrived twice at once, and the other copy recorded it.
    if (recordError && recordError.code !== "23505") throw new Error(`Could not record the event: ${recordError.message}`);
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (error) {
    console.error(JSON.stringify({
      event: "stripe_webhook_failed", type: event.type, id: event.id,
      message: error instanceof Error ? error.message : String(error),
    }));
    return new Response("Webhook handling failed", { status: 500 });
  }
});

function subscriptionIdOf(event: Stripe.Event): string | null {
  const object = event.data.object as unknown as Record<string, unknown>;
  const ref = (value: unknown) => typeof value === "string" ? value
    : value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string" ? (value as { id: string }).id
    : null;
  switch (event.type) {
    case "checkout.session.completed":
      return (object.mode === "subscription") ? ref(object.subscription) : null;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      return ref(object.id);
    case "invoice.payment_failed":
    case "invoice.paid": {
      // Newer API versions nest it under parent.subscription_details.
      const parent = object.parent as { subscription_details?: { subscription?: unknown } } | undefined;
      return ref(object.subscription) ?? ref(parent?.subscription_details?.subscription);
    }
    default:
      return null;
  }
}

/** The Supabase account a subscription belongs to: set by Checkout, or looked up by customer. */
async function userIdFor(event: Stripe.Event, subscription: Stripe.Subscription): Promise<string | null> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.client_reference_id) return session.client_reference_id;
  }
  if (subscription.metadata?.user_id) return subscription.metadata.user_id;
  const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
  const { data, error } = await serviceClient().from("billing_customers")
    .select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  // A failed read is not an unknown customer: throw, so Stripe sends the event again.
  if (error) throw new Error(`Could not look up the customer: ${error.message}`);
  return data?.user_id ?? null;
}

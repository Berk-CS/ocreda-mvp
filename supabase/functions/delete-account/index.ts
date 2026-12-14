import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authenticateRequest, isAuthenticationError } from "../_shared/auth.ts";
import { corsHeaders } from "../_shared/gemini.ts";
import { serviceClient, stripeClient } from "../_shared/stripe.ts";

/**
 * Deletes the signed-in person's account for good. POST { confirm: "DELETE" }.
 *
 * In this order, so a failure never leaves someone paying for an account that
 * is gone, and trying again is always safe:
 *   1. Stripe: deleting the customer ends every subscription at once and stops
 *      all future charges. Stripe keeps its own record of past payments.
 *   2. Profile photos, which live in storage, outside the database.
 *   3. The account. Everything with their user id goes with it (on delete
 *      cascade); past AI spend stays, with no name attached.
 *
 * Notes other people saved from a shared link are those people's own copies
 * and stay with them.
 */

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

type Service = ReturnType<typeof serviceClient>;

async function endBilling(service: Service, userId: string): Promise<void> {
  const { data, error } = await service.from("billing_customers")
    .select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (error) {
    // The billing tables are not there yet, so nobody can be paying.
    if (error.code === "PGRST205" || error.code === "42P01") return;
    throw new Error(`Could not read the billing row: ${error.message}`);
  }
  if (!data?.stripe_customer_id) return;
  try {
    await stripeClient().customers.del(data.stripe_customer_id);
  } catch (error) {
    // Already deleted by an earlier try.
    if ((error as { code?: string })?.code === "resource_missing") return;
    throw error;
  }
}

async function deletePhotos(service: Service, userId: string): Promise<void> {
  const avatars = service.storage.from("avatars");
  const { data, error } = await avatars.list(userId);
  if (error) throw new Error(`Could not list photos: ${error.message}`);
  if (!data?.length) return;
  const { error: removeError } = await avatars.remove(data.map((file) => `${userId}/${file.name}`));
  if (removeError) throw new Error(`Could not delete photos: ${removeError.message}`);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let step = "sign-in";
  try {
    // Always the caller's own account, never an id from the request.
    const { user } = await authenticateRequest(req);
    const body = await req.json().catch(() => ({})) as { confirm?: string };
    if (body.confirm !== "DELETE") return json({ error: "Type DELETE to confirm." }, 400);

    const service = serviceClient();
    step = "billing";
    await endBilling(service, user.id);
    step = "photos";
    await deletePhotos(service, user.id);
    step = "account";
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) throw new Error(error.message);
    return json({ deleted: true });
  } catch (error) {
    if (isAuthenticationError(error)) return json({ error: "Sign in again to continue." }, 401);
    console.error(JSON.stringify({ event: "delete_account_failed", step, message: error instanceof Error ? error.message : String(error) }));
    return json({ error: step === "billing"
      ? "We couldn't cancel your subscription, so nothing was deleted. Please try again, or write to hello@ocreda.com."
      : "We couldn't finish deleting your account. Please try again, or write to hello@ocreda.com." }, 500);
  }
});

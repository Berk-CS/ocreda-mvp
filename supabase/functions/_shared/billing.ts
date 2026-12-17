import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "./gemini.ts";

/**
 * The paywall on the server. Every Edge Function that spends AI credit calls
 * this before its first model call: when the person's free trial has ended and
 * they have no subscription, it returns a 402 for the app to show the
 * subscribe screen; otherwise null. Subscribers and anyone before billing
 * launches always pass; admins are treated like anyone else (see public.billing_access()).
 *
 * Notes themselves are never behind this: only the AI features.
 */
export const SUBSCRIPTION_REQUIRED_MESSAGE =
  "You need a subscription to keep using AI search and insights.";

export async function aiAccessRefusal(req: Request): Promise<Response | null> {
  const authorization = req.headers.get("Authorization");
  if (!authorization) return null; // The function's own sign-in check answers this.

  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authorization } } },
  );
  const { data, error } = await client.rpc("billing_access");
  if (error) {
    // Before the billing migration is deployed the function does not exist:
    // nobody is charged yet, so let the request through. Any other error
    // (a bad session) is left to the function's own sign-in check.
    if (error.code !== "PGRST202" && error.code !== "42883") {
      console.error(JSON.stringify({ event: "billing_access_failed", code: error.code }));
    }
    return null;
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || row.has_access !== false) return null;

  return new Response(
    JSON.stringify({ error: SUBSCRIPTION_REQUIRED_MESSAGE, code: "subscription_required" }),
    { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

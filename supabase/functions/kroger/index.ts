// kroger: the app's only way to reach Kroger's Public API, so the client
// secret (and, from step K2, users' Kroger sign-ins) never reach the browser.
// Plan: docs/kroger-integration.md. Modules:
// - request.ts: checking what the app asks for
// - krogerClient.ts: the app token (cached) and calls to Kroger
// - locations.ts: stores near a ZIP code
// - ../_shared/cors.ts: which sites may call this function
//
// verify_jwt is on (the default), so only signed-in users reach this code.
// Errors returned to the app are fixed, friendly messages; logs get Kroger's
// status code only, never the user's input.

import { corsHeaders, parseAllowedOrigins } from "../_shared/cors.ts";
import { createAppTokenProvider, KROGER_UNAVAILABLE, KrogerError } from "./krogerClient.ts";
import { findStoresNear } from "./locations.ts";
import { type KrogerRequest, parseKrogerRequest } from "./request.ts";

const allowedOrigins = parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS"));

const clientId = Deno.env.get("KROGER_CLIENT_ID");
const clientSecret = Deno.env.get("KROGER_CLIENT_SECRET");
const getAppToken = clientId && clientSecret ? createAppTokenProvider({ clientId, clientSecret }) : null;

/** Does what the app asked; the JSON to send back. */
async function handle(request: KrogerRequest, getAppToken: () => Promise<string>): Promise<unknown> {
  switch (request.action) {
    case "locations":
      return { stores: await findStoresNear(request.zipCode, getAppToken) };
  }
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request.headers.get("Origin"), allowedOrigins);
  const jsonResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Use POST." }, 405);
  }
  if (!request.headers.get("Authorization")?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sign in to use Kroger." }, 401);
  }
  if (!getAppToken) {
    console.error("kroger: KROGER_CLIENT_ID or KROGER_CLIENT_SECRET is not set");
    return jsonResponse({ error: KROGER_UNAVAILABLE }, 500);
  }

  const parsed = parseKrogerRequest(await request.json().catch(() => null));
  if ("error" in parsed) {
    return jsonResponse({ error: parsed.error }, 400);
  }

  try {
    return jsonResponse(await handle(parsed, getAppToken));
  } catch (error) {
    if (error instanceof KrogerError) {
      console.error(`kroger: ${parsed.action} failed (Kroger status ${error.krogerStatus ?? "none"})`);
      return jsonResponse({ error: error.message }, error.status);
    }
    const reason = error instanceof Error ? error.name : "unknown";
    console.error(`kroger: ${parsed.action} failed (${reason})`);
    return jsonResponse({ error: KROGER_UNAVAILABLE }, 502);
  }
});

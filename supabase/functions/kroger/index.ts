// kroger: the app's only way to reach Kroger's Public API, so the client
// secret and users' Kroger sign-ins never reach the browser.
// Plan: docs/kroger-integration.md. Modules:
// - request.ts: checking what the app asks for
// - caller.ts: the signed-in user's id, from Supabase Auth
// - krogerClient.ts: the app token (cached) and calls to Kroger
// - locations.ts: stores near a ZIP code
// - products.ts: matching grocery items to products at a store
// - oauth.ts: signing a user in to Kroger (authorization code grant)
// - tokenCrypto.ts: encrypting their refresh token
// - connections.ts: the server-only kroger_connections table
// - cart.ts: adding to the user's Kroger cart
// - ../_shared/cors.ts: which sites may call this function
//
// verify_jwt is on (the default), so only signed-in users reach this code.
// Errors returned to the app are fixed, friendly messages; logs get status
// codes only, never the user's input or tokens.

import { corsHeaders, parseAllowedOrigins } from "../_shared/cors.ts";
import { getCallerId, publicKeyFrom } from "./caller.ts";
import { addToCart, NOT_CONNECTED } from "./cart.ts";
import {
  adminAccessFrom,
  deleteConnection,
  getConnection,
  saveConnection,
  updateRefreshToken,
  type AdminAccess,
} from "./connections.ts";
import { createAppTokenProvider, KROGER_UNAVAILABLE, KrogerError } from "./krogerClient.ts";
import { findStoresNear } from "./locations.ts";
import { matchProducts, productOptionsPage } from "./products.ts";
import { buildAuthorizeUrl, exchangeCode, parseRedirectUris, refreshUserToken, SIGN_IN_EXPIRED } from "./oauth.ts";
import { type KrogerRequest, parseKrogerRequest } from "./request.ts";
import { decryptToken, encryptToken, importTokenKey } from "./tokenCrypto.ts";

const allowedOrigins = parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS"));
const redirectUris = parseRedirectUris(Deno.env.get("KROGER_REDIRECT_URIS"));

const clientId = Deno.env.get("KROGER_CLIENT_ID");
const clientSecret = Deno.env.get("KROGER_CLIENT_SECRET");
const credentials = clientId && clientSecret ? { clientId, clientSecret } : null;
const getAppToken = credentials ? createAppTokenProvider(credentials) : null;

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const publicKey = publicKeyFrom(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"), Deno.env.get("SUPABASE_ANON_KEY"));
const adminAccess = adminAccessFrom(
  supabaseUrl,
  Deno.env.get("SUPABASE_SECRET_KEYS"),
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
);
// Imported per request (it's cheap), so a bad key fails that request with a
// logged reason instead of an unhandled rejection at startup.
const tokenKeyText = Deno.env.get("KROGER_TOKEN_KEY");

type Setup = {
  credentials: { clientId: string; clientSecret: string };
  getAppToken: () => Promise<string>;
  adminAccess: AdminAccess;
  tokenKeyText: string;
};

/** Does what the app asked, for this user; the JSON to send back. */
async function handle(request: KrogerRequest, userId: string, setup: Setup): Promise<unknown> {
  switch (request.action) {
    case "locations":
      return { stores: await findStoresNear(request.zipCode, setup.getAppToken) };
    case "products":
      return { matches: await matchProducts(request.locationId, request.items, setup.getAppToken) };
    case "product-options":
      return productOptionsPage(request.locationId, request.term, request.start, setup.getAppToken);
    case "authorize-url":
      return { url: buildAuthorizeUrl(setup.credentials.clientId, request.redirectUri, request.state) };
    case "connect": {
      const { refreshToken } = await exchangeCode(setup.credentials, request.code, request.redirectUri);
      const encrypted = await encryptToken(await importTokenKey(setup.tokenKeyText), refreshToken, userId);
      const connectedAt = await saveConnection(setup.adminAccess, userId, encrypted);
      return { connected: true, connectedAt };
    }
    case "status": {
      const row = await getConnection(setup.adminAccess, userId);
      return { connected: row !== null, connectedAt: row?.connectedAt ?? null };
    }
    case "disconnect":
      await deleteConnection(setup.adminAccess, userId);
      return { connected: false, connectedAt: null };
    case "cart-add": {
      const accessToken = await userAccessToken(userId, setup);
      await addToCart(accessToken, request.items, request.modality);
      return { added: request.items.length };
    }
  }
}

/**
 * The user's Kroger access token, from their stored sign-in. A missing,
 * unreadable, or rejected sign-in is forgotten, and the app is told to
 * connect again (409).
 */
async function userAccessToken(userId: string, setup: Setup): Promise<string> {
  const row = await getConnection(setup.adminAccess, userId);
  if (!row) throw new KrogerError(NOT_CONNECTED, 409, null);
  const key = await importTokenKey(setup.tokenKeyText);
  const refreshToken = await decryptToken(key, row.refreshTokenEncrypted, userId);
  if (!refreshToken) {
    await deleteConnection(setup.adminAccess, userId);
    throw new KrogerError(NOT_CONNECTED, 409, null);
  }
  try {
    const tokens = await refreshUserToken(setup.credentials, refreshToken);
    if (tokens.refreshToken && tokens.refreshToken !== refreshToken) {
      await updateRefreshToken(setup.adminAccess, userId, await encryptToken(key, tokens.refreshToken, userId));
    }
    return tokens.accessToken;
  } catch (error) {
    if (error instanceof KrogerError && error.message === SIGN_IN_EXPIRED) {
      await deleteConnection(setup.adminAccess, userId);
      throw new KrogerError(NOT_CONNECTED, 409, error.krogerStatus);
    }
    throw error;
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
  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sign in to use Kroger." }, 401);
  }
  if (!credentials || !getAppToken || !supabaseUrl || !publicKey || !adminAccess || !tokenKeyText) {
    console.error("kroger: a required secret is missing (Kroger credentials, token key, or Supabase keys)");
    return jsonResponse({ error: KROGER_UNAVAILABLE }, 500);
  }

  const parsed = parseKrogerRequest(await request.json().catch(() => null), redirectUris);
  if ("error" in parsed) {
    return jsonResponse({ error: parsed.error }, 400);
  }

  try {
    const userId = await getCallerId(supabaseUrl, publicKey, authorization);
    if (!userId) return jsonResponse({ error: "Sign in to use Kroger." }, 401);
    return jsonResponse(await handle(parsed, userId, { credentials, getAppToken, adminAccess, tokenKeyText }));
  } catch (error) {
    if (error instanceof KrogerError) {
      console.error(`kroger: ${parsed.action} failed (Kroger status ${error.krogerStatus ?? "none"})`);
      return jsonResponse({ error: error.message }, error.status);
    }
    // Our own errors carry no user data (statuses and names only).
    const reason = error instanceof Error ? error.message : "unknown";
    console.error(`kroger: ${parsed.action} failed (${reason})`);
    return jsonResponse({ error: KROGER_UNAVAILABLE }, 502);
  }
});

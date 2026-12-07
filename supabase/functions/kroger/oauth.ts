// Signing a user in to Kroger (the authorization code grant), so the
// function can add to their cart. The user signs in on Kroger's own page;
// Kroger sends them back to the app's /kroger/callback with a code, which
// the app passes here to exchange for tokens.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

import { errorForStatus, KROGER_API, KrogerError, KROGER_UNAVAILABLE } from "./krogerClient.ts";

/** Adding to the cart is all the app asks Kroger for. */
export const CART_SCOPE = "cart.basic:write";

const TIMEOUT_MS = 10_000;

/** The callback URLs registered with Kroger (docs/kroger-integration.md,
 *  P10). Kroger rejects any other, and so does this function. */
export const DEFAULT_REDIRECT_URIS: readonly string[] = [
  "https://www.allbluemeals.com/kroger/callback",
  "http://localhost:5173/kroger/callback",
];

/** The `KROGER_REDIRECT_URIS` secret (comma-separated) replaces the defaults when set. */
export function parseRedirectUris(value: string | undefined): readonly string[] {
  const uris = (value ?? "")
    .split(",")
    .map((uri) => uri.trim())
    .filter(Boolean);
  return uris.length > 0 ? uris : DEFAULT_REDIRECT_URIS;
}

export function buildAuthorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const params = new URLSearchParams({
    scope: CART_SCOPE,
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
  });
  return `${KROGER_API}/connect/oauth2/authorize?${params}`;
}

export const SIGN_IN_EXPIRED = "That Kroger sign-in didn't work or has expired. Try connecting again.";

type Credentials = { clientId: string; clientSecret: string };

/** Posts to Kroger's token endpoint as the app; the refresh token Kroger returns. */
async function requestUserTokens(
  credentials: Credentials,
  form: Record<string, string>,
  fetchFn: typeof fetch
): Promise<{ refreshToken: string | null; accessToken: string }> {
  const response = await fetchFn(`${KROGER_API}/connect/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${btoa(`${credentials.clientId}:${credentials.clientSecret}`)}`,
    },
    body: new URLSearchParams(form),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // A bad or reused code, or a revoked refresh token, comes back as 400/401.
  if (response.status === 400 || response.status === 401) {
    throw new KrogerError(SIGN_IN_EXPIRED, 400, response.status);
  }
  if (!response.ok) throw errorForStatus(response.status);

  const body: unknown = await response.json().catch(() => null);
  const record = typeof body === "object" && body !== null ? body : {};
  const refreshToken = "refresh_token" in record ? record.refresh_token : null;
  const accessToken = "access_token" in record ? record.access_token : null;
  if (typeof accessToken !== "string" || !accessToken) throw new KrogerError(KROGER_UNAVAILABLE, 502, null);
  return { refreshToken: typeof refreshToken === "string" && refreshToken ? refreshToken : null, accessToken };
}

/** Exchanges the code from Kroger's callback for the user's tokens. */
export async function exchangeCode(
  credentials: Credentials,
  code: string,
  redirectUri: string,
  fetchFn: typeof fetch = fetch
): Promise<{ refreshToken: string; accessToken: string }> {
  const tokens = await requestUserTokens(
    credentials,
    { grant_type: "authorization_code", code, redirect_uri: redirectUri },
    fetchFn
  );
  // Staying signed in (P2) needs the refresh token.
  if (!tokens.refreshToken) throw new KrogerError(KROGER_UNAVAILABLE, 502, null);
  return { refreshToken: tokens.refreshToken, accessToken: tokens.accessToken };
}

/**
 * A fresh access token (30 minutes) from the user's stored refresh token.
 * Kroger may send a new refresh token too (rotation is undocumented), and
 * then it replaces the stored one. A revoked or expired one throws
 * SIGN_IN_EXPIRED (status 400).
 */
export function refreshUserToken(
  credentials: Credentials,
  refreshToken: string,
  fetchFn: typeof fetch = fetch
): Promise<{ refreshToken: string | null; accessToken: string }> {
  return requestUserTokens(credentials, { grant_type: "refresh_token", refresh_token: refreshToken }, fetchFn);
}

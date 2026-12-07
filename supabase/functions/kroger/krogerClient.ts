// Calling Kroger's Public API (https://api.kroger.com/v1) as the app itself
// (the client credentials grant). The app token is cached until shortly before
// it expires, so most requests make one call to Kroger, not two.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

export const KROGER_API = "https://api.kroger.com/v1";

/** Kroger requests are cut off after this long, so the function always answers. */
const TIMEOUT_MS = 10_000;

/** Refresh the app token this long before Kroger says it expires. */
const EXPIRY_MARGIN_MS = 60_000;

/** A failed Kroger call, with the status the function should answer with. */
export class KrogerError extends Error {
  /** The status the function answers the app with. */
  readonly status: number;
  /** Kroger's own status, for the logs (null when Kroger answered oddly). */
  readonly krogerStatus: number | null;

  constructor(message: string, status: number, krogerStatus: number | null) {
    super(message);
    this.name = "KrogerError";
    this.status = status;
    this.krogerStatus = krogerStatus;
  }
}

export const KROGER_UNAVAILABLE = "Kroger isn't available right now. Try again later.";
export const KROGER_BUSY = "Kroger is busy right now. Wait a minute and try again.";

/** Turns a Kroger error status into what the app is told. */
export const errorForStatus = (krogerStatus: number): KrogerError =>
  krogerStatus === 429
    ? new KrogerError(KROGER_BUSY, 503, krogerStatus)
    : new KrogerError(KROGER_UNAVAILABLE, 502, krogerStatus);

type Fetch = typeof fetch;

type Credentials = { clientId: string; clientSecret: string };

/**
 * Gets app tokens, reusing one until it's about to expire. The scope covers
 * product search (Locations needs none).
 */
export function createAppTokenProvider(credentials: Credentials, fetchFn: Fetch = fetch, now = () => Date.now()) {
  let cached: { token: string; expiresAt: number } | null = null;

  return async function getAppToken(): Promise<string> {
    if (cached && cached.expiresAt > now()) return cached.token;

    const response = await fetchFn(`${KROGER_API}/connect/oauth2/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${btoa(`${credentials.clientId}:${credentials.clientSecret}`)}`,
      },
      body: new URLSearchParams({ grant_type: "client_credentials", scope: "product.compact" }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw errorForStatus(response.status);

    const body: unknown = await response.json().catch(() => null);
    const token = typeof body === "object" && body !== null && "access_token" in body ? body.access_token : null;
    const expiresIn = typeof body === "object" && body !== null && "expires_in" in body ? body.expires_in : null;
    if (typeof token !== "string" || !token) throw new KrogerError(KROGER_UNAVAILABLE, 502, null);

    const lifetimeMs = typeof expiresIn === "number" && expiresIn > 0 ? expiresIn * 1000 : 0;
    cached = { token, expiresAt: now() + lifetimeMs - EXPIRY_MARGIN_MS };
    return token;
  };
}

/** GET a Kroger API path with the app token; the JSON body, still unchecked. */
export async function getWithAppToken(
  path: string,
  params: Record<string, string>,
  getAppToken: () => Promise<string>,
  fetchFn: Fetch = fetch
): Promise<unknown> {
  const token = await getAppToken();
  const response = await fetchFn(`${KROGER_API}${path}?${new URLSearchParams(params)}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw errorForStatus(response.status);
  return response.json().catch(() => null);
}

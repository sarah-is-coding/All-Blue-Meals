// Who is calling: the signed-in user's id, checked by Supabase Auth from the
// request's own token. The gateway already rejects requests without a valid
// token (verify_jwt), but the id must come from Auth, never from the body.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

const TIMEOUT_MS = 10_000;

/** The project's publishable key (or the legacy anon key), sent as `apikey`
 *  when asking Auth who the token belongs to. */
export function publicKeyFrom(publishableKeysJson: string | undefined, legacyAnonKey: string | undefined): string | null {
  try {
    const keys: unknown = JSON.parse(publishableKeysJson ?? "null");
    const key = typeof keys === "object" && keys !== null && "default" in keys ? keys.default : null;
    if (typeof key === "string" && key) return key;
  } catch {
    // Not JSON: fall back to the legacy key.
  }
  return legacyAnonKey || null;
}

/** The user id for the request's token, or null when Auth doesn't accept it. */
export async function getCallerId(
  supabaseUrl: string,
  publicKey: string,
  authorization: string,
  fetchFn: typeof fetch = fetch
): Promise<string | null> {
  const response = await fetchFn(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: publicKey, Authorization: authorization },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) return null;
  const user: unknown = await response.json().catch(() => null);
  const id = typeof user === "object" && user !== null && "id" in user ? user.id : null;
  return typeof id === "string" && id ? id : null;
}

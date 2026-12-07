// The kroger_connections table: one row per user holding their encrypted
// Kroger refresh token. Browsers can't reach it at all (no grants, deny-all
// policies; docs/kroger-integration.md, D1), so this function reads and
// writes it through the Data API with the project's secret key. Every call
// is filtered by the caller's verified user id.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

export type ConnectionRow = { refreshTokenEncrypted: string; connectedAt: string };

/** How to reach the Data API as the server. New secret keys go only in the
 *  `apikey` header; the legacy service_role key (a JWT) also as a bearer. */
export type AdminAccess = { supabaseUrl: string; apiKey: string; legacyJwt: boolean };

const TIMEOUT_MS = 10_000;

/** The secret key from the function's environment: the new `sb_secret_…`
 *  key (`SUPABASE_SECRET_KEYS`, a JSON object by name), else the legacy
 *  service_role key. Null when neither is set. */
export function adminAccessFrom(
  supabaseUrl: string | undefined,
  secretKeysJson: string | undefined,
  legacyServiceRoleKey: string | undefined
): AdminAccess | null {
  if (!supabaseUrl) return null;
  try {
    const keys: unknown = JSON.parse(secretKeysJson ?? "null");
    const key = typeof keys === "object" && keys !== null && "default" in keys ? keys.default : null;
    if (typeof key === "string" && key) return { supabaseUrl, apiKey: key, legacyJwt: false };
  } catch {
    // Not JSON: fall back to the legacy key.
  }
  return legacyServiceRoleKey ? { supabaseUrl, apiKey: legacyServiceRoleKey, legacyJwt: true } : null;
}

const headers = (access: AdminAccess, extra: Record<string, string> = {}): Record<string, string> => ({
  apikey: access.apiKey,
  ...(access.legacyJwt ? { Authorization: `Bearer ${access.apiKey}` } : {}),
  ...extra,
});

const tableUrl = (access: AdminAccess, query: string) =>
  `${access.supabaseUrl}/rest/v1/kroger_connections?${query}`;

const fail = (what: string, status: number) => new Error(`kroger_connections ${what} failed (${status})`);

export async function getConnection(
  access: AdminAccess,
  userId: string,
  fetchFn: typeof fetch = fetch
): Promise<ConnectionRow | null> {
  const response = await fetchFn(
    tableUrl(access, `select=refresh_token_encrypted,connected_at&user_id=eq.${encodeURIComponent(userId)}`),
    { headers: headers(access, { Accept: "application/json" }), signal: AbortSignal.timeout(TIMEOUT_MS) }
  );
  if (!response.ok) throw fail("read", response.status);
  const rows: unknown = await response.json();
  const row: unknown = Array.isArray(rows) ? rows[0] : null;
  if (typeof row !== "object" || row === null) return null;
  const encrypted = "refresh_token_encrypted" in row ? row.refresh_token_encrypted : null;
  const connectedAt = "connected_at" in row ? row.connected_at : null;
  return typeof encrypted === "string" && typeof connectedAt === "string"
    ? { refreshTokenEncrypted: encrypted, connectedAt }
    : null;
}

/** Saves (or replaces) the user's encrypted token; when they connected. */
export async function saveConnection(
  access: AdminAccess,
  userId: string,
  refreshTokenEncrypted: string,
  fetchFn: typeof fetch = fetch
): Promise<string> {
  const now = new Date().toISOString();
  const response = await fetchFn(tableUrl(access, "on_conflict=user_id&select=connected_at"), {
    method: "POST",
    headers: headers(access, {
      "Content-Type": "application/json",
      Accept: "application/json",
      Prefer: "resolution=merge-duplicates,return=representation",
    }),
    body: JSON.stringify({
      user_id: userId,
      refresh_token_encrypted: refreshTokenEncrypted,
      connected_at: now,
      updated_at: now,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw fail("save", response.status);
  return now;
}

export async function deleteConnection(
  access: AdminAccess,
  userId: string,
  fetchFn: typeof fetch = fetch
): Promise<void> {
  const response = await fetchFn(tableUrl(access, `user_id=eq.${encodeURIComponent(userId)}`), {
    method: "DELETE",
    headers: headers(access),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw fail("delete", response.status);
}

/** Replaces the user's encrypted token after Kroger rotated it, keeping
 *  when they connected. */
export async function updateRefreshToken(
  access: AdminAccess,
  userId: string,
  refreshTokenEncrypted: string,
  fetchFn: typeof fetch = fetch
): Promise<void> {
  const response = await fetchFn(tableUrl(access, `user_id=eq.${encodeURIComponent(userId)}`), {
    method: "PATCH",
    headers: headers(access, { "Content-Type": "application/json" }),
    body: JSON.stringify({ refresh_token_encrypted: refreshTokenEncrypted, updated_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw fail("update", response.status);
}

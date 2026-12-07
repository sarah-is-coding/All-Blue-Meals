// The browser's side of signing in to Kroger. Before leaving for Kroger's
// sign-in page, the app saves a random `state` and where to come back to;
// Kroger sends the same state back, and the callback page only accepts a
// code whose state matches (so another site can't finish a sign-in for the
// user). Saved in sessionStorage: it's only needed in this tab, briefly.

const STORAGE_KEY = "planmymeals:kroger:sign-in";

export const CALLBACK_PATH = "/kroger/callback";

/** Where Kroger sends the user back to on this site (registered with Kroger). */
export const krogerCallbackUrl = (origin: string = window.location.origin): string => `${origin}${CALLBACK_PATH}`;

/** 32 random URL-safe characters. */
export function createSignInState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Only paths inside this app (never "//other.site" or a full URL). */
export const safeReturnTo = (value: unknown): string =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/preferences";

export type PendingSignIn = { state: string; returnTo: string };

export function savePendingSignIn(pending: PendingSignIn): void {
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
}

/** The sign-in this tab started, or null. Reading doesn't clear it (React
 *  may render the callback page twice); clear it once it's been used. */
export function readPendingSignIn(): PendingSignIn | null {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const state = "state" in parsed ? parsed.state : null;
    const returnTo = "returnTo" in parsed ? parsed.returnTo : null;
    return typeof state === "string" && state ? { state, returnTo: safeReturnTo(returnTo) } : null;
  } catch {
    return null;
  }
}

export function clearPendingSignIn(): void {
  window.sessionStorage.removeItem(STORAGE_KEY);
}

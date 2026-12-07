// Checking what the app asks the kroger function to do. The body is unknown
// until checked, so each action's fields are validated before use.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

export type KrogerRequest =
  | { action: "locations"; zipCode: string }
  /** Where to send the user to sign in to Kroger. */
  | { action: "authorize-url"; redirectUri: string; state: string }
  /** Finish signing in: exchange Kroger's code and keep the sign-in. */
  | { action: "connect"; code: string; redirectUri: string }
  | { action: "status" }
  | { action: "disconnect" };

export type ParsedKrogerRequest = KrogerRequest | { error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The app's random sign-in state: URL-safe, 16–128 characters. */
const isState = (value: string) => /^[A-Za-z0-9_-]{16,128}$/.test(value);

/** Kroger's code: printable, no spaces, a sane length. */
const isCode = (value: string) => /^[\x21-\x7e]{1,2048}$/.test(value);

export function parseKrogerRequest(body: unknown, allowedRedirectUris: readonly string[]): ParsedKrogerRequest {
  if (!isRecord(body)) return { error: "Send a JSON body with an action." };

  const redirectUri = text(body.redirectUri);
  const badRedirect = { error: "This site can't connect to Kroger." };

  switch (body.action) {
    case "locations": {
      const zipCode = text(body.zipCode);
      if (!/^\d{5}$/.test(zipCode)) return { error: "Enter a 5-digit ZIP code." };
      return { action: "locations", zipCode };
    }
    case "authorize-url": {
      if (!allowedRedirectUris.includes(redirectUri)) return badRedirect;
      const state = text(body.state);
      if (!isState(state)) return { error: "Start connecting to Kroger again." };
      return { action: "authorize-url", redirectUri, state };
    }
    case "connect": {
      if (!allowedRedirectUris.includes(redirectUri)) return badRedirect;
      const code = text(body.code);
      if (!isCode(code)) return { error: "That Kroger sign-in didn't work. Try connecting again." };
      return { action: "connect", code, redirectUri };
    }
    case "status":
      return { action: "status" };
    case "disconnect":
      return { action: "disconnect" };
    default:
      return { error: "Unknown action." };
  }
}

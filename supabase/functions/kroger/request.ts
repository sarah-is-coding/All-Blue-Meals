// Checking what the app asks the kroger function to do. The body is unknown
// until checked, so each action's fields are validated before use.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

export type KrogerRequest = { action: "locations"; zipCode: string };

export type ParsedKrogerRequest = KrogerRequest | { error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseKrogerRequest(body: unknown): ParsedKrogerRequest {
  if (!isRecord(body)) return { error: "Send a JSON body with an action." };

  switch (body.action) {
    case "locations": {
      const zipCode = typeof body.zipCode === "string" ? body.zipCode.trim() : "";
      if (!/^\d{5}$/.test(zipCode)) return { error: "Enter a 5-digit ZIP code." };
      return { action: "locations", zipCode };
    }
    default:
      return { error: "Unknown action." };
  }
}

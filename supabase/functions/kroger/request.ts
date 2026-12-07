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
  | { action: "disconnect" }
  /** Match grocery items to products at a store. */
  | { action: "products"; locationId: string; items: Array<{ key: string; term: string; productId?: string }> }
  /** One page of a term's products, for the options row. */
  | { action: "product-options"; locationId: string; term: string; start: number }
  /** Add products to the user's Kroger cart. */
  | {
      action: "cart-add";
      items: Array<{ upc: string; quantity: number }>;
      modality: "PICKUP" | "DELIVERY";
    };

export type ParsedKrogerRequest = KrogerRequest | { error: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** The app's random sign-in state: URL-safe, 16–128 characters. */
const isState = (value: string) => /^[A-Za-z0-9_-]{16,128}$/.test(value);

/** The most items one sync may search (docs/kroger-integration.md, D4). */
export const MAX_SYNC_ITEMS = 60;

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
    case "products": {
      const locationId = text(body.locationId);
      if (!/^[A-Za-z0-9]{1,20}$/.test(locationId)) return { error: "Choose your Kroger store in Preferences first." };
      if (!Array.isArray(body.items) || body.items.length === 0) return { error: "There's nothing to match." };
      if (body.items.length > MAX_SYNC_ITEMS) {
        return { error: `Kroger can match up to ${MAX_SYNC_ITEMS} items at a time.` };
      }
      const items: Array<{ key: string; term: string; productId?: string }> = [];
      for (const raw of body.items) {
        const key = isRecord(raw) ? text(raw.key) : "";
        const term = isRecord(raw) ? text(raw.term).slice(0, 100) : "";
        const productId = isRecord(raw) ? text(raw.productId) : "";
        if (!/^[A-Za-z0-9_-]{1,40}$/.test(key)) return { error: "There's a problem with the list. Build it again." };
        if (productId && !/^[0-9]{1,40}$/.test(productId)) {
          return { error: "There's a problem with the list. Build it again." };
        }
        items.push(productId ? { key, term, productId } : { key, term });
      }
      return { action: "products", locationId, items };
    }
    case "product-options": {
      const locationId = text(body.locationId);
      if (!/^[A-Za-z0-9]{1,20}$/.test(locationId)) return { error: "Choose your Kroger store in Preferences first." };
      const term = text(body.term).slice(0, 100);
      if (term.length < 3) return { error: "Type at least 3 letters to search Kroger." };
      const start = typeof body.start === "number" && Number.isInteger(body.start) ? body.start : -1;
      if (start < 0 || start > 250) return { error: "There are no more options." };
      return { action: "product-options", locationId, term, start };
    }
    case "cart-add": {
      const modality = body.fulfillment === "delivery" ? "DELIVERY" : body.fulfillment === "pickup" ? "PICKUP" : null;
      if (!modality) return { error: "Choose pickup or delivery in Preferences." };
      if (!Array.isArray(body.items) || body.items.length === 0) return { error: "There's nothing to add." };
      if (body.items.length > MAX_SYNC_ITEMS) return { error: `Kroger can take up to ${MAX_SYNC_ITEMS} items at a time.` };
      const items: Array<{ upc: string; quantity: number }> = [];
      for (const raw of body.items) {
        const upc = isRecord(raw) ? text(raw.upc) : "";
        const quantity = isRecord(raw) ? raw.quantity : null;
        if (!/^[0-9]{1,40}$/.test(upc) || typeof quantity !== "number" || !Number.isInteger(quantity)) {
          return { error: "There's a problem with the list. Sync it again." };
        }
        if (quantity < 1 || quantity > 99) return { error: "Quantities go from 1 to 99." };
        items.push({ upc, quantity });
      }
      return { action: "cart-add", items, modality };
    }
    default:
      return { error: "Unknown action." };
  }
}

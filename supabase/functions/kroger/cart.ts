// Adding items to the user's Kroger cart (Cart API, `PUT /v1/cart/add`,
// scope cart.basic:write), with their access token. Kroger can only add:
// the app can't read the cart or take things out, and checkout happens in
// Kroger's app or site.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

import { errorForStatus, KROGER_API, KrogerError } from "./krogerClient.ts";

export type CartItem = { upc: string; quantity: number };
export type Modality = "PICKUP" | "DELIVERY";

const TIMEOUT_MS = 15_000;

export const NOT_CONNECTED = "Connect your Kroger account to add items to your cart.";

export async function addToCart(
  accessToken: string,
  items: readonly CartItem[],
  modality: Modality,
  fetchFn: typeof fetch = fetch
): Promise<void> {
  const response = await fetchFn(`${KROGER_API}/cart/add`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ items: items.map((item) => ({ upc: item.upc, quantity: item.quantity, modality })) }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // Kroger refused the user's token: they need to connect again.
  if (response.status === 401 || response.status === 403) throw new KrogerError(NOT_CONNECTED, 409, response.status);
  if (!response.ok) throw errorForStatus(response.status);
}

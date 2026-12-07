// What goes to the Kroger cart (docs/kroger-integration.md, K5): each
// unticked item's product and quantity (P7), skipping products that can't be
// bought now. Two items with the same product ("olive oil" and
// "extra-virgin olive oil" matching the same bottle) go once, with the
// larger quantity: each item's quantity was chosen for that item alone, and
// adding them up would usually buy too much.

import type { KrogerFulfillment } from "../../../lib/preferences/types";
import type { KrogerProduct } from "../types";
import { availabilityOf, canBuy } from "./krogerAvailability";

export type CartLine = { product: KrogerProduct | null; quantity: number };

export type KrogerCartPlan = {
  /** What to send: one entry per product. */
  items: Array<{ upc: string; quantity: number }>;
  /** Grocery items with a product that can be bought (what the button counts). */
  itemCount: number;
  /** Items whose product is out of stock or not available the user's way. */
  unavailable: number;
  /** Items left out because another item has the same product. */
  merged: number;
};

export function planCart(lines: readonly CartLine[], fulfillment: KrogerFulfillment): KrogerCartPlan {
  const byUpc = new Map<string, number>();
  let itemCount = 0;
  let unavailable = 0;
  let merged = 0;
  for (const { product, quantity } of lines) {
    if (!product) continue;
    if (!canBuy(availabilityOf(product, fulfillment))) {
      unavailable += 1;
      continue;
    }
    itemCount += 1;
    const earlier = byUpc.get(product.upc);
    if (earlier !== undefined) merged += 1;
    byUpc.set(product.upc, Math.max(earlier ?? 0, quantity));
  }
  return {
    items: [...byUpc].map(([upc, quantity]) => ({ upc, quantity })),
    itemCount,
    unavailable,
    merged,
  };
}

/** Where the user checks out: their Kroger cart. */
export const KROGER_CART_URL = "https://www.kroger.com/cart";

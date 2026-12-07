// Whether a Kroger product can be bought now, the way the user shops
// (pickup or delivery). Kroger's search includes out-of-stock products: a
// real sync on 2026-12-07 returned 24 of 166 as temporarily out of stock
// (docs/kroger-integration.md). So the app prefers available ones and says
// when a product isn't.

import type { KrogerFulfillment } from "../../../lib/preferences/types";
import type { KrogerMatch, KrogerProduct } from "../types";

export type Availability = "available" | "low" | "out" | "not-for-fulfillment";

export function availabilityOf(product: KrogerProduct, fulfillment: KrogerFulfillment): Availability {
  if (product.stockLevel === "TEMPORARILY_OUT_OF_STOCK") return "out";
  // When Kroger doesn't say how it can be bought, assume it can.
  if (product.availableFor && !product.availableFor[fulfillment]) return "not-for-fulfillment";
  return product.stockLevel === "LOW" ? "low" : "available";
}

export const canBuy = (availability: Availability): boolean => availability === "available" || availability === "low";

/** The product to use for an item: Kroger's best match that can be bought
 *  now, else its best match anyway (labelled as unavailable). */
export function chooseProduct(match: KrogerMatch | undefined, fulfillment: KrogerFulfillment): KrogerProduct | null {
  if (!match) return null;
  return match.options.find((product) => canBuy(availabilityOf(product, fulfillment))) ?? match.options[0] ?? null;
}

/** What the label on a product says, or null when it needs none. */
export function availabilityLabel(availability: Availability, fulfillment: KrogerFulfillment): string | null {
  switch (availability) {
    case "low":
      return "Low stock";
    case "out":
      return "Out of stock";
    case "not-for-fulfillment":
      return fulfillment === "pickup" ? "Not available for pickup" : "Not available for delivery";
    case "available":
      return null;
  }
}

/**
 * Why the item shows a product other than Kroger's best match, or null when
 * it shows the best match. Switching can change the kind of product (fresh
 * basil out of stock → dried basil), so the card says so (plan, D5).
 */
export function switchedReason(match: KrogerMatch | undefined, fulfillment: KrogerFulfillment): string | null {
  const first = match?.options[0];
  const chosen = chooseProduct(match, fulfillment);
  if (!first || !chosen || chosen === first) return null;
  return availabilityOf(first, fulfillment) === "out"
    ? "Top match out of stock: showing next best"
    : `Top match not available for ${fulfillment}: showing next best`;
}

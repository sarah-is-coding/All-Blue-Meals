// Prices and the estimated total for a synced grocery list. Only Kroger's own
// prices count (docs/kroger-integration.md, P6): an item without one, or
// whose product can't be bought now, is left out of the total and counted,
// so the page can say so.

import type { KrogerFulfillment } from "../../../lib/preferences/types";
import type { KrogerMatch, KrogerProduct } from "../types";
import { availabilityOf, canBuy, chooseProduct } from "./krogerAvailability";

/** What the product costs now: the sale price when there is one. */
export const priceOf = (product: KrogerProduct): number | null => product.salePrice ?? product.regularPrice;

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
export const formatPrice = (amount: number): string => dollars.format(amount);

export type KrogerEstimate = {
  /** Sum of the priced items, in dollars (rounded to cents). */
  total: number;
  /** Items with a Kroger price (in the total). */
  priced: number;
  /** Matched items Kroger gave no price for (not in the total). */
  unpriced: number;
  /** Items whose product is out of stock or can't be had by the user's
   *  pickup/delivery choice (not in the total). */
  unavailable: number;
};

/** The estimated total for these items' chosen products (quantity 1 each,
 *  P4). Items without a match aren't counted at all. */
export function estimateTotal(
  matches: ReadonlyArray<KrogerMatch | undefined>,
  fulfillment: KrogerFulfillment
): KrogerEstimate {
  let cents = 0;
  let priced = 0;
  let unpriced = 0;
  let unavailable = 0;
  for (const match of matches) {
    const product = chooseProduct(match, fulfillment);
    if (!product) continue;
    if (!canBuy(availabilityOf(product, fulfillment))) {
      unavailable += 1;
      continue;
    }
    const price = priceOf(product);
    if (price === null) unpriced += 1;
    else {
      cents += Math.round(price * 100);
      priced += 1;
    }
  }
  return { total: cents / 100, priced, unpriced, unavailable };
}

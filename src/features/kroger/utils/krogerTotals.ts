// Prices and the estimated total for a synced grocery list. Only Kroger's own
// prices count (docs/kroger-integration.md, P6): an item without one is left
// out of the total and counted, so the page can say so.

import type { KrogerMatch, KrogerProduct } from "../types";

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
};

/** The estimated total for these items' top matches (quantity 1 each, P4).
 *  Items without a match aren't counted at all. */
export function estimateTotal(matches: ReadonlyArray<KrogerMatch | undefined>): KrogerEstimate {
  let cents = 0;
  let priced = 0;
  let unpriced = 0;
  for (const match of matches) {
    const top = match?.options[0];
    if (!top) continue;
    const price = priceOf(top);
    if (price === null) unpriced += 1;
    else {
      cents += Math.round(price * 100);
      priced += 1;
    }
  }
  return { total: cents / 100, priced, unpriced };
}

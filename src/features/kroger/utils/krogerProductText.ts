// How a Kroger product reads in the list.

import type { KrogerProduct } from "../types";

const squash = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The size to show next to the product, or "" when Kroger's own name
 *  already says it ("Asparagus 12/10OZ" with size "10 oz"). */
export function sizeLabel(product: Pick<KrogerProduct, "description" | "size">): string {
  const size = product.size.trim();
  if (!size) return "";
  return squash(product.description).includes(squash(size)) ? "" : size;
}

/** "+11 options"; past 49, "50+ options": Kroger's counts are loose
 *  ("+476" for garlic) and the options row stops loading at about 50. */
export function optionsLabel(others: number): string {
  if (others >= 50) return "50+ options";
  return `+${others} ${others === 1 ? "option" : "options"}`;
}

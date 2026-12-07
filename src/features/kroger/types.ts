/** A store offered when picking one (from the kroger edge function). */
export type KrogerStoreOption = {
  locationId: string;
  /** The store's name as Kroger gives it ("Kroger Hyde Park"). */
  name: string;
  /** One line: "3760 Paxton Ave, Cincinnati, OH 45209" (may be empty). */
  address: string;
};

/** A product at the user's store (from the kroger function's `products`). */
export type KrogerProduct = {
  productId: string;
  upc: string;
  description: string;
  brand: string;
  /** "1 lb", "16 oz" (may be empty). */
  size: string;
  /** Kroger's prices at the store, in dollars; null when Kroger gives none. */
  regularPrice: number | null;
  /** The sale price, only when lower than the regular price. */
  salePrice: number | null;
  /** Kroger's stock level at the store; null when Kroger doesn't say. */
  stockLevel: KrogerStockLevel | null;
  /** Whether it can be picked up or delivered from the store; null when
   *  Kroger doesn't say. */
  availableFor: { pickup: boolean; delivery: boolean } | null;
  /** A small photo (Kroger's own URL), shown only in the options row. */
  imageUrl: string | null;
};

export type KrogerStockLevel = "HIGH" | "LOW" | "TEMPORARILY_OUT_OF_STOCK";

/** The products matching one grocery item: the best first, and how many
 *  matched in all. */
export type KrogerMatch = {
  options: KrogerProduct[];
  total: number;
  /** The shorter term that found these, when the item's name found
   *  nothing ("parsley" for "flat-leaf parsley"). */
  searchedTerm?: string;
  /** The user's remembered product: `options` is just that product. */
  picked?: boolean;
  /** The user had a remembered product the store doesn't have now;
   *  `options` are the name search's. */
  pickMissing?: boolean;
};

/** A product the user picked for an ingredient, remembered for next time
 *  (the kroger_product_picks table). */
export type KrogerPick = {
  ingredientId: string;
  productId: string;
  upc: string;
  description: string;
  size: string;
  quantity: number;
};

/** Whether the user's Kroger account is connected (so items can be added
 *  to their Kroger cart). The sign-in itself never leaves the server. */
export type KrogerConnection = {
  connected: boolean;
  /** When they connected (ISO timestamp), or null. */
  connectedAt: string | null;
};

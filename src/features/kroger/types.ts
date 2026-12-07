/** A store offered when picking one (from the kroger edge function). */
export type KrogerStoreOption = {
  locationId: string;
  /** The store's name as Kroger gives it ("Kroger Hyde Park"). */
  name: string;
  /** One line: "3760 Paxton Ave, Cincinnati, OH 45209" (may be empty). */
  address: string;
};

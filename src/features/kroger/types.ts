/** A store offered when picking one (from the kroger edge function). */
export type KrogerStoreOption = {
  locationId: string;
  /** The store's name as Kroger gives it ("Kroger Hyde Park"). */
  name: string;
  /** One line: "3760 Paxton Ave, Cincinnati, OH 45209" (may be empty). */
  address: string;
};

/** Whether the user's Kroger account is connected (so items can be added
 *  to their Kroger cart). The sign-in itself never leaves the server. */
export type KrogerConnection = {
  connected: boolean;
  /** When they connected (ISO timestamp), or null. */
  connectedAt: string | null;
};

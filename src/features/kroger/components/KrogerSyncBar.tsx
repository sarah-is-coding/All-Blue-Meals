import type { ReactNode } from "react";
import type { KrogerEstimate } from "../utils/krogerTotals";
import { formatPrice } from "../utils/krogerTotals";
import { MAX_SYNC_ITEMS } from "../queries";

type Props = {
  storeName: string;
  /** The user has synced this list (matches may still be loading). */
  synced: boolean;
  syncing: boolean;
  error: string | null;
  /** The total for the unticked, matched items, once synced. */
  estimate: KrogerEstimate | null;
  /** The list is longer than one sync can match. */
  truncated: boolean;
  /** Something worth saying that isn't a sync error (e.g. a pick that
   *  couldn't be saved for next time). */
  notice?: string | null;
  /** Shown under the total once synced (the cart action). */
  children?: ReactNode;
  /** Sync the list, or once synced, refresh it (or try again after an error). */
  onSync: () => void;
};

/** The Kroger line above a grocery list: the store, Sync, and the estimated
 *  total once synced (docs/kroger-integration.md, P6 and P8). */
export default function KrogerSyncBar({
  storeName,
  synced,
  syncing,
  error,
  estimate,
  truncated,
  notice = null,
  children,
  onSync,
}: Props) {
  return (
    <div className="kroger-sync">
      <div className="kroger-sync__row">
        {/* Kroger's store names already say the chain ("Kroger - W Broad",
            "Ralphs - Silver Lake"), so no label of our own. */}
        <p className="kroger-sync__store">{storeName}</p>
        {/* "Find", not "Sync": this only looks products up; the cart button
            is what sends anything to Kroger. Once found, the same button
            refreshes prices and stock. */}
        <button
          type="button"
          className={`btn btn--small ${synced && !error ? "btn--ghost" : "btn--primary"}`}
          disabled={syncing}
          onClick={onSync}
        >
          {syncing ? "Finding…" : error ? "Try again" : synced ? "Refresh prices" : "Find at Kroger"}
        </button>
      </div>
      {estimate && estimate.priced > 0 ? (
        <p className="kroger-sync__total" role="status">
          Estimated total <strong>{formatPrice(estimate.total)}</strong> for {estimate.priced}{" "}
          {estimate.priced === 1 ? "item" : "items"} at Kroger prices
          {estimate.unpriced > 0
            ? `, plus ${estimate.unpriced} ${estimate.unpriced === 1 ? "item" : "items"} without a price`
            : ""}
          {estimate.unavailable > 0 ? ` (${estimate.unavailable} not available right now)` : ""}.
        </p>
      ) : null}
      {estimate && estimate.priced === 0 && estimate.unpriced > 0 ? (
        <p className="kroger-sync__total" role="status">
          Kroger didn't give prices for these items.
        </p>
      ) : null}
      {children}
      {truncated ? (
        <p className="kroger-sync__note">Kroger matches the first {MAX_SYNC_ITEMS} items on a list.</p>
      ) : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="kroger-sync__note" role="alert">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

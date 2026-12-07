import { useEffect, useId, useRef, useState } from "react";
import { useDebouncedValue } from "../../../lib/hooks/useDebouncedValue";
import type { KrogerFulfillment } from "../../../lib/preferences/types";
import { MAX_QUANTITY } from "../hooks/useKrogerShopping";
import { useKrogerProductOptions } from "../queries";
import type { KrogerMatch, KrogerProduct } from "../types";
import { availabilityLabel, availabilityOf } from "../utils/krogerAvailability";
import { sizeLabel } from "../utils/krogerProductText";
import { formatPrice } from "../utils/krogerTotals";

type Props = {
  id: string;
  /** The grocery item, e.g. "asparagus": what the row searches by default. */
  itemName: string;
  locationId: string;
  /** The sync's matches for the item: the row's first cards. */
  firstPage: KrogerMatch | undefined;
  fulfillment: KrogerFulfillment;
  selectedProductId: string | null;
  quantity: number;
  onPick: (product: KrogerProduct) => void;
  onQuantityChange: (quantity: number) => void;
  onClose: () => void;
};

/**
 * A grocery item's other Kroger products, under the item: a row of cards
 * that scrolls sideways and loads more as the user nears the end, a search
 * box for other products, and the quantity (docs/kroger-integration.md, P3,
 * K4). Tapping a card picks it.
 */
export default function KrogerOptionsRow({
  id,
  itemName,
  locationId,
  firstPage,
  fulfillment,
  selectedProductId,
  quantity,
  onPick,
  onQuantityChange,
  onClose,
}: Props) {
  const searchId = useId();
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 280);
  const searching = debounced.length >= 3;
  const options = useKrogerProductOptions({
    locationId,
    term: searching ? debounced : itemName,
    // The sync's matches are the first page of the item's own search.
    firstPage: searching ? undefined : firstPage,
    enabled: true,
  });

  // Load the next page when the end of the row scrolls into view. The
  // observer is a browser API outside React, so an effect is the place.
  const scrollerRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  const { hasMore, loadMore } = options;
  const loadMoreRef = useRef(loadMore);
  useEffect(() => {
    loadMoreRef.current = loadMore;
  });
  useEffect(() => {
    const end = endRef.current;
    if (!hasMore || !end || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { root: scrollerRef.current, rootMargin: "0px 240px 0px 0px" }
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasMore, options.products.length]);

  return (
    <div
      id={id}
      className="kroger-options"
      role="region"
      aria-label={`Kroger options for ${itemName}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <div className="kroger-options__search">
        <label htmlFor={searchId} className="kroger-options__search-label">
          Search Kroger
        </label>
        <input
          id={searchId}
          type="search"
          className="kroger-options__search-input"
          placeholder={`Other ${itemName}…`}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {options.loading ? <p className="kroger-options__status">Loading products…</p> : null}
      {options.error ? (
        <p className="error" role="alert">
          {options.error}
        </p>
      ) : null}
      {!options.loading && !options.error && options.products.length === 0 ? (
        <p className="kroger-options__status">
          {searching ? `No Kroger products for “${debounced}”.` : "Search for this item at Kroger."}
        </p>
      ) : null}

      {options.products.length > 0 ? (
        <ul ref={scrollerRef} className="kroger-options__list" aria-label="Products">
          {options.products.map((product) => {
            const availability = availabilityOf(product, fulfillment);
            const label = availabilityLabel(availability, fulfillment);
            const price = product.salePrice ?? product.regularPrice;
            const size = sizeLabel(product);
            const selected = product.productId === selectedProductId;
            return (
              <li key={product.productId} className="kroger-options__item">
                <button
                  type="button"
                  className={`kroger-option${selected ? " kroger-option--selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onPick(product)}
                >
                  {product.imageUrl ? (
                    <img className="kroger-option__image" src={product.imageUrl} alt="" loading="lazy" width={72} height={72} />
                  ) : (
                    <span className="kroger-option__image kroger-option__image--none" aria-hidden="true" />
                  )}
                  <span className="kroger-option__name">{product.description}</span>
                  {size ? <span className="kroger-option__size">{size}</span> : null}
                  <span className={`kroger-option__price${product.salePrice !== null ? " kroger-option__price--sale" : ""}`}>
                    {price !== null ? formatPrice(price) : "No price"}
                  </span>
                  {label ? (
                    <span className={`kroger-match__stock kroger-match__stock--${availability}`}>{label}</span>
                  ) : null}
                  {selected ? <span className="kroger-option__check">✓ Picked</span> : null}
                </button>
              </li>
            );
          })}
          {options.hasMore || options.loadingMore ? (
            <li ref={endRef} className="kroger-options__more" aria-live="polite">
              {options.loadingMore ? "Loading…" : ""}
            </li>
          ) : null}
          {options.stoppedEarly ? (
            <li className="kroger-options__end">Not here? Search above for something more specific.</li>
          ) : null}
        </ul>
      ) : null}

      <div className="kroger-options__footer">
        <div className="kroger-options__quantity" role="group" aria-label="Quantity">
          <span className="kroger-options__quantity-label">Quantity</span>
          <button
            type="button"
            className="kroger-options__step"
            aria-label="One fewer"
            disabled={quantity <= 1}
            onClick={() => onQuantityChange(quantity - 1)}
          >
            −
          </button>
          <output className="kroger-options__quantity-value" aria-live="polite">
            {quantity}
          </output>
          <button
            type="button"
            className="kroger-options__step"
            aria-label="One more"
            disabled={quantity >= MAX_QUANTITY}
            onClick={() => onQuantityChange(quantity + 1)}
          >
            +
          </button>
        </div>
        <button type="button" className="btn btn--ghost btn--small" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}

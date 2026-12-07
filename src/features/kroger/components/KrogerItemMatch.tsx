import type { KrogerFulfillment } from "../../../lib/preferences/types";
import type { KrogerMatch, KrogerProduct } from "../types";
import { availabilityLabel, availabilityOf, switchedReason } from "../utils/krogerAvailability";
import { optionsLabel, sizeLabel } from "../utils/krogerProductText";
import { formatPrice } from "../utils/krogerTotals";

type Props = {
  match: KrogerMatch;
  /** The item's product: the user's pick, else Kroger's best match that can
   *  be bought now (null when nothing matched). */
  product: KrogerProduct | null;
  /** True when the user picked `product` themselves. */
  picked: boolean;
  quantity: number;
  /** How the user gets groceries: decides which products count as available. */
  fulfillment: KrogerFulfillment;
  /** The options row's id, and whether it's open (the chip toggles it). */
  optionsId: string;
  optionsOpen: boolean;
  onToggleOptions: () => void;
};

/**
 * The Kroger product for a grocery item: a small photo, name and price on
 * one line; stock, size, and a chip that opens the other options below
 * (docs/kroger-integration.md, P3, P11). The price is for the quantity
 * ("$9.00" with "2 × $4.50" below); a sale shows what it was.
 */
export default function KrogerItemMatch({
  match,
  product,
  picked,
  quantity,
  fulfillment,
  optionsId,
  optionsOpen,
  onToggleOptions,
}: Props) {
  const toggle = (label: string) => (
    <button
      type="button"
      className="kroger-match__more"
      aria-expanded={optionsOpen}
      aria-controls={optionsId}
      onClick={onToggleOptions}
    >
      {label}
      <span className="kroger-match__chevron" aria-hidden="true">
        {optionsOpen ? "▴" : "▾"}
      </span>
    </button>
  );

  if (!product) {
    return (
      <div className="kroger-match kroger-match--none">
        <span className="kroger-match__name">No match at Kroger</span>
        <span className="kroger-match__details">{toggle("Search Kroger")}</span>
      </div>
    );
  }

  const availability = availabilityOf(product, fulfillment);
  const label = availabilityLabel(availability, fulfillment);
  const unavailable = availability === "out" || availability === "not-for-fulfillment";
  const switched = picked ? null : switchedReason(match, fulfillment);
  const others = Math.max(match.total - 1, 0);
  const size = sizeLabel(product);
  const onSale = product.salePrice !== null;
  const price = product.salePrice ?? product.regularPrice;

  return (
    <div className={`kroger-match${unavailable ? " kroger-match--unavailable" : ""}`}>
      {product.imageUrl ? (
        <img className="kroger-match__image" src={product.imageUrl} alt="" loading="lazy" width={44} height={44} />
      ) : (
        <span className="kroger-match__image kroger-match__image--none" aria-hidden="true" />
      )}
      <span className="kroger-match__name" title={product.description}>
        {product.description}
      </span>
      {/* Right column: what it costs and how much you get. */}
      <span className="kroger-match__pricing">
        <span className={`kroger-match__price${onSale ? " kroger-match__price--sale" : ""}`}>
          {price !== null ? formatPrice(price * quantity) : "No price"}
        </span>
        {quantity > 1 && price !== null ? (
          <span className="kroger-match__quantity">
            {quantity} × {formatPrice(price)}
          </span>
        ) : null}
        {size ? <span className="kroger-match__size">{size}</span> : null}
        {onSale && product.regularPrice !== null ? (
          <span className="kroger-match__was">
            was <s>{formatPrice(product.regularPrice * quantity)}</s>
          </span>
        ) : null}
      </span>
      {/* Under the name: the options toggle first, then stock and notes. */}
      <span className="kroger-match__details">
        {toggle(picked || others === 0 ? "Change" : optionsLabel(others))}
        {label ? (
          <span className={`kroger-match__stock kroger-match__stock--${availability}`}>{label}</span>
        ) : null}
        {switched ? <span className="kroger-match__switched">{switched}</span> : null}
        {picked ? <span className="kroger-match__picked">Your pick</span> : null}
        {match.pickMissing && !picked ? (
          <span className="kroger-match__switched">Your usual pick isn't at this store</span>
        ) : null}
        {match.searchedTerm && !picked ? (
          <span className="kroger-match__searched">Searched “{match.searchedTerm}”</span>
        ) : null}
      </span>
    </div>
  );
}

import type { KrogerFulfillment } from "../../../lib/preferences/types";
import type { KrogerMatch } from "../types";
import { availabilityLabel, availabilityOf, chooseProduct, switchedReason } from "../utils/krogerAvailability";
import { sizeLabel } from "../utils/krogerProductText";
import { formatPrice } from "../utils/krogerTotals";

type Props = {
  match: KrogerMatch;
  /** How the user gets groceries: decides which products count as available. */
  fulfillment: KrogerFulfillment;
};

/**
 * The Kroger product for a grocery item: Kroger's best match that can be
 * bought now (out-of-stock ones are passed over when another matches). Name
 * and price on one line; size, stock, and how many other products matched
 * below (docs/kroger-integration.md, P3). A sale price shows what it was.
 */
export default function KrogerItemMatch({ match, fulfillment }: Props) {
  const product = chooseProduct(match, fulfillment);
  if (!product) return <p className="kroger-match kroger-match--none">No match at Kroger</p>;

  const availability = availabilityOf(product, fulfillment);
  const label = availabilityLabel(availability, fulfillment);
  const switched = switchedReason(match, fulfillment);
  const unavailable = availability === "out" || availability === "not-for-fulfillment";
  const others = Math.max(match.total - 1, 0);
  const size = sizeLabel(product);
  const onSale = product.salePrice !== null;
  const price = product.salePrice ?? product.regularPrice;

  return (
    <div className={`kroger-match${unavailable ? " kroger-match--unavailable" : ""}`}>
      <span className="kroger-match__name" title={product.description}>
        {product.description}
      </span>
      <span className={`kroger-match__price${onSale ? " kroger-match__price--sale" : ""}`}>
        {price !== null ? formatPrice(price) : "No price"}
      </span>
      <span className="kroger-match__details">
        {label ? (
          <span className={`kroger-match__stock kroger-match__stock--${availability}`}>{label}</span>
        ) : null}
        {switched ? <span className="kroger-match__switched">{switched}</span> : null}
        {size ? <span className="kroger-match__size">{size}</span> : null}
        {match.searchedTerm ? (
          <span className="kroger-match__searched">Searched “{match.searchedTerm}”</span>
        ) : null}
        {others > 0 ? (
          <span className="kroger-match__more">
            +{others} {others === 1 ? "option" : "options"}
          </span>
        ) : null}
      </span>
      {onSale && product.regularPrice !== null ? (
        <span className="kroger-match__was">
          was <s>{formatPrice(product.regularPrice)}</s>
        </span>
      ) : null}
    </div>
  );
}

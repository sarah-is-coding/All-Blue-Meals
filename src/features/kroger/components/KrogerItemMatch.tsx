import type { KrogerMatch } from "../types";
import { sizeLabel } from "../utils/krogerProductText";
import { formatPrice } from "../utils/krogerTotals";

type Props = {
  match: KrogerMatch;
};

/**
 * The Kroger product picked for a grocery item (the top match): its name and
 * price on one line, its size and how many other products matched below
 * (docs/kroger-integration.md, P3). A sale price shows what it was.
 */
export default function KrogerItemMatch({ match }: Props) {
  const [top] = match.options;
  if (!top) return <p className="kroger-match kroger-match--none">No match at Kroger</p>;

  const others = Math.max(match.total - 1, 0);
  const size = sizeLabel(top);
  const onSale = top.salePrice !== null;
  const price = top.salePrice ?? top.regularPrice;

  return (
    <div className="kroger-match">
      <span className="kroger-match__name" title={top.description}>
        {top.description}
      </span>
      <span className={`kroger-match__price${onSale ? " kroger-match__price--sale" : ""}`}>
        {price !== null ? formatPrice(price) : "No price"}
      </span>
      {size || others > 0 ? (
        <span className="kroger-match__details">
          {size ? <span className="kroger-match__size">{size}</span> : null}
          {others > 0 ? (
            <span className="kroger-match__more">
              +{others} {others === 1 ? "option" : "options"}
            </span>
          ) : null}
        </span>
      ) : null}
      {onSale && top.regularPrice !== null ? (
        <span className="kroger-match__was">
          was <s>{formatPrice(top.regularPrice)}</s>
        </span>
      ) : null}
    </div>
  );
}

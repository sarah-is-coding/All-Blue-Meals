import { estimateTotal, formatPrice, priceOf } from "../../../../features/kroger/utils/krogerTotals";
import type { KrogerMatch, KrogerProduct } from "../../../../features/kroger/types";

const product = (regularPrice: number | null, salePrice: number | null = null): KrogerProduct => ({
  productId: "p",
  upc: "1",
  description: "Thing",
  brand: "",
  size: "",
  regularPrice,
  salePrice,
});
const match = (top: KrogerProduct | null): KrogerMatch => ({ options: top ? [top] : [], total: top ? 3 : 0 });

describe("Kroger totals", () => {
  it("uses the sale price when there is one", () => {
    expect(priceOf(product(4.29, 3.99))).toBe(3.99);
    expect(priceOf(product(4.29))).toBe(4.29);
    expect(priceOf(product(null))).toBeNull();
  });

  it("adds the top matches' prices to the cent, counting items without a price", () => {
    expect(
      estimateTotal([match(product(0.1)), match(product(0.2)), match(product(4.29, 3.99)), match(product(null)), match(null), undefined])
    ).toEqual({ total: 4.29, priced: 3, unpriced: 1 });
  });

  it("is zero for nothing", () => {
    expect(estimateTotal([])).toEqual({ total: 0, priced: 0, unpriced: 0 });
  });

  it("formats dollars", () => {
    expect(formatPrice(4.5)).toBe("$4.50");
    expect(formatPrice(1234.5)).toBe("$1,234.50");
  });
});

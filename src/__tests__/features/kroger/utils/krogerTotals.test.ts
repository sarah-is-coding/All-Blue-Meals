import { estimateTotal, formatPrice, priceOf } from "../../../../features/kroger/utils/krogerTotals";
import type { KrogerProduct } from "../../../../features/kroger/types";

const product = (regularPrice: number | null, salePrice: number | null = null): KrogerProduct => ({
  productId: "p",
  upc: "1",
  description: "Thing",
  brand: "",
  size: "",
  regularPrice,
  salePrice,
  stockLevel: "HIGH",
  availableFor: { pickup: true, delivery: true },
  imageUrl: null,
});
const line = (item: KrogerProduct | null, quantity = 1) => ({ product: item, quantity });

describe("Kroger totals", () => {
  it("uses the sale price when there is one", () => {
    expect(priceOf(product(4.29, 3.99))).toBe(3.99);
    expect(priceOf(product(4.29))).toBe(4.29);
    expect(priceOf(product(null))).toBeNull();
  });

  it("adds the products' prices to the cent, counting items without a price", () => {
    expect(
      estimateTotal([line(product(0.1)), line(product(0.2)), line(product(4.29, 3.99)), line(product(null)), line(null)], "pickup")
    ).toEqual({ total: 4.29, priced: 3, unpriced: 1, unavailable: 0 });
  });

  it("multiplies by quantity", () => {
    expect(estimateTotal([line(product(4.29), 3), line(product(0.1), 2)], "pickup")).toMatchObject({
      total: 13.07,
      priced: 2,
    });
  });

  it("leaves out products that are out of stock or can't be had the user's way", () => {
    const out = { ...product(5), stockLevel: "TEMPORARILY_OUT_OF_STOCK" as const };
    const deliveryOnly = { ...product(7), availableFor: { pickup: false, delivery: true } };
    expect(estimateTotal([line(out), line(deliveryOnly), line(product(1))], "pickup")).toEqual({
      total: 1,
      priced: 1,
      unpriced: 0,
      unavailable: 2,
    });
    expect(estimateTotal([line(deliveryOnly)], "delivery")).toMatchObject({ total: 7, unavailable: 0 });
  });

  it("is zero for nothing", () => {
    expect(estimateTotal([], "pickup")).toEqual({ total: 0, priced: 0, unpriced: 0, unavailable: 0 });
  });

  it("formats dollars", () => {
    expect(formatPrice(4.5)).toBe("$4.50");
    expect(formatPrice(1234.5)).toBe("$1,234.50");
  });
});

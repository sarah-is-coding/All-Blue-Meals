import { planCart } from "../../../../features/kroger/utils/krogerCart";
import type { KrogerProduct } from "../../../../features/kroger/types";

const product = (upc: string, overrides: Partial<KrogerProduct> = {}): KrogerProduct => ({
  productId: upc,
  upc,
  description: `Product ${upc}`,
  brand: "",
  size: "",
  regularPrice: 1,
  salePrice: null,
  stockLevel: "HIGH",
  availableFor: { pickup: true, delivery: true },
  imageUrl: null,
  ...overrides,
});

describe("planCart", () => {
  it("sends each item's product and quantity", () => {
    expect(planCart([{ product: product("1"), quantity: 2 }, { product: product("2"), quantity: 1 }], "pickup")).toEqual({
      items: [
        { upc: "1", quantity: 2 },
        { upc: "2", quantity: 1 },
      ],
      itemCount: 2,
      unavailable: 0,
      merged: 0,
    });
  });

  it("sends a product shared by two items once, with the larger quantity", () => {
    const oil = product("oil");
    expect(planCart([{ product: oil, quantity: 1 }, { product: oil, quantity: 2 }], "pickup")).toEqual({
      items: [{ upc: "oil", quantity: 2 }],
      itemCount: 2,
      unavailable: 0,
      merged: 1,
    });
  });

  it("skips items without a product, and products that can't be bought the user's way", () => {
    const plan = planCart(
      [
        { product: null, quantity: 1 },
        { product: product("out", { stockLevel: "TEMPORARILY_OUT_OF_STOCK" }), quantity: 1 },
        { product: product("deliveryOnly", { availableFor: { pickup: false, delivery: true } }), quantity: 1 },
        { product: product("ok"), quantity: 1 },
      ],
      "pickup"
    );
    expect(plan).toEqual({ items: [{ upc: "ok", quantity: 1 }], itemCount: 1, unavailable: 2, merged: 0 });
  });
});

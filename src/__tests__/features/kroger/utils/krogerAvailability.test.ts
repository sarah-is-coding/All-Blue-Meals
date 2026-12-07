import {
  availabilityLabel,
  availabilityOf,
  chooseProduct,
  switchedReason,
} from "../../../../features/kroger/utils/krogerAvailability";
import type { KrogerProduct } from "../../../../features/kroger/types";

const product = (overrides: Partial<KrogerProduct> = {}): KrogerProduct => ({
  productId: "p",
  upc: "1",
  description: "Thing",
  brand: "",
  size: "",
  regularPrice: 1,
  salePrice: null,
  stockLevel: "HIGH",
  availableFor: { pickup: true, delivery: true },
  imageUrl: null,
  ...overrides,
});

describe("availabilityOf", () => {
  it("is available, low, out, or not available the user's way", () => {
    expect(availabilityOf(product(), "pickup")).toBe("available");
    expect(availabilityOf(product({ stockLevel: "LOW" }), "pickup")).toBe("low");
    expect(availabilityOf(product({ stockLevel: "TEMPORARILY_OUT_OF_STOCK" }), "pickup")).toBe("out");
    expect(availabilityOf(product({ availableFor: { pickup: false, delivery: true } }), "pickup")).toBe(
      "not-for-fulfillment"
    );
    expect(availabilityOf(product({ availableFor: { pickup: false, delivery: true } }), "delivery")).toBe("available");
  });

  it("assumes a product can be had when Kroger doesn't say", () => {
    expect(availabilityOf(product({ stockLevel: null, availableFor: null }), "delivery")).toBe("available");
  });
});

describe("chooseProduct", () => {
  it("takes Kroger's best match that can be bought now", () => {
    const out = product({ productId: "out", stockLevel: "TEMPORARILY_OUT_OF_STOCK" });
    const low = product({ productId: "low", stockLevel: "LOW" });
    expect(chooseProduct({ options: [out, low], total: 2 }, "pickup")?.productId).toBe("low");
  });

  it("falls back to the best match when none can be bought, and is null without a match", () => {
    const out = product({ productId: "out", stockLevel: "TEMPORARILY_OUT_OF_STOCK" });
    expect(chooseProduct({ options: [out], total: 1 }, "pickup")?.productId).toBe("out");
    expect(chooseProduct({ options: [], total: 0 }, "pickup")).toBeNull();
    expect(chooseProduct(undefined, "pickup")).toBeNull();
  });
});

describe("availabilityLabel", () => {
  it("labels low and unavailable products only", () => {
    expect(availabilityLabel("available", "pickup")).toBeNull();
    expect(availabilityLabel("low", "pickup")).toBe("Low stock");
    expect(availabilityLabel("out", "pickup")).toBe("Out of stock");
    expect(availabilityLabel("not-for-fulfillment", "pickup")).toBe("Not available for pickup");
    expect(availabilityLabel("not-for-fulfillment", "delivery")).toBe("Not available for delivery");
  });
});

describe("switchedReason", () => {
  it("says why the first choice was passed over", () => {
    const out = product({ productId: "fresh", stockLevel: "TEMPORARILY_OUT_OF_STOCK" });
    const deliveryOnly = product({ productId: "d", availableFor: { pickup: false, delivery: true } });
    const ok = product({ productId: "dried" });
    expect(switchedReason({ options: [out, ok], total: 2 }, "pickup")).toBe("Top match out of stock: showing next best");
    expect(switchedReason({ options: [deliveryOnly, ok], total: 2 }, "pickup")).toBe(
      "Top match not available for pickup: showing next best"
    );
  });

  it("is null when the first choice is shown", () => {
    const out = product({ stockLevel: "TEMPORARILY_OUT_OF_STOCK" });
    expect(switchedReason({ options: [product(), out], total: 2 }, "pickup")).toBeNull();
    expect(switchedReason({ options: [out], total: 1 }, "pickup")).toBeNull();
    expect(switchedReason(undefined, "pickup")).toBeNull();
  });
});

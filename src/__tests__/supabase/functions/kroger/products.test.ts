// @vitest-environment node
import { KROGER_BUSY } from "../../../../../supabase/functions/kroger/krogerClient.ts";
import {
  mapProducts,
  matchProducts,
  summarizeAvailability,
} from "../../../../../supabase/functions/kroger/products.ts";

const BUTTER = {
  productId: "0001111089308",
  upc: "0001111089308",
  brand: "Kroger",
  description: "Kroger Salted Butter Sticks",
  items: [
    {
      size: "1 lb",
      price: { regular: 4.29, promo: 3.99 },
      inventory: { stockLevel: "LOW" },
      fulfillment: { instore: true, curbside: true, delivery: false, shiptohome: false },
    },
  ],
};

const answer = (data: unknown[], total = data.length) =>
  new Response(JSON.stringify({ data, meta: { pagination: { start: 0, limit: 5, total } } }));

describe("mapProducts", () => {
  it("keeps what the list shows: description, size, and prices at the store", () => {
    expect(mapProducts({ data: [BUTTER], meta: { pagination: { total: 37 } } })).toEqual({
      options: [
        {
          productId: "0001111089308",
          upc: "0001111089308",
          description: "Kroger Salted Butter Sticks",
          brand: "Kroger",
          size: "1 lb",
          regularPrice: 4.29,
          salePrice: 3.99,
          stockLevel: "LOW",
          fulfillment: { instore: true, curbside: true, delivery: false, shiptohome: false },
        },
      ],
      total: 37,
    });
  });

  it("only counts a sale price that's lower, and treats 0 as no price", () => {
    const [noSale] = mapProducts({ data: [{ ...BUTTER, items: [{ price: { regular: 4.29, promo: 0 } }] }] }).options;
    expect(noSale).toMatchObject({ regularPrice: 4.29, salePrice: null, size: "" });
    const [higher] = mapProducts({ data: [{ ...BUTTER, items: [{ price: { regular: 4.29, promo: 5 } }] }] }).options;
    expect(higher?.salePrice).toBeNull();
    const [none] = mapProducts({ data: [{ ...BUTTER, items: [] }] }).options;
    expect(none).toMatchObject({ regularPrice: null, salePrice: null });
  });

  it("drops products without an id, a numeric UPC, or a description", () => {
    expect(
      mapProducts({
        data: [{ ...BUTTER, productId: "" }, { ...BUTTER, upc: "abc" }, { ...BUTTER, description: 3 }, null],
      })
    ).toEqual({ options: [], total: 0 });
  });
});

describe("matchProducts", () => {
  const getAppToken = () => Promise.resolve("tok");

  it("searches each item at the store and returns matches by key", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () => answer([BUTTER], 12));

    const matches = await matchProducts(
      "01400943",
      [
        { key: "0", term: "butter" },
        { key: "1", term: "flour" },
      ],
      getAppToken,
      fetchFn
    );

    expect(Object.keys(matches).sort()).toEqual(["0", "1"]);
    expect(matches["0"]?.total).toBe(12);
    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/v1/products");
    expect(url.searchParams.get("filter.term")).toBe("butter");
    expect(url.searchParams.get("filter.locationId")).toBe("01400943");
    expect(url.searchParams.get("filter.limit")).toBe("5");
  });

  it("skips terms Kroger can't search and keeps going when one search fails", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 500 }))
      .mockResolvedValueOnce(answer([BUTTER]));

    const matches = await matchProducts(
      "01400943",
      [
        { key: "a", term: "ok" },
        { key: "b", term: "eggs" },
        { key: "c", term: "butter" },
      ],
      getAppToken,
      fetchFn
    );

    expect(matches.a).toEqual({ options: [], total: 0 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect([matches.b?.total, matches.c?.total].sort()).toEqual([0, 1]);
  });

  it("stops when Kroger is busy, so the app can say so", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 429 }));
    await expect(
      matchProducts("01400943", [{ key: "0", term: "butter" }], getAppToken, fetchFn)
    ).rejects.toMatchObject({ message: KROGER_BUSY });
  });
});

describe("stock and fulfillment", () => {
  it("leaves them null when Kroger doesn't say, and ignores unknown stock levels", () => {
    const [product] = mapProducts({
      data: [{ ...BUTTER, items: [{ price: { regular: 1 }, inventory: { stockLevel: "PLENTY" } }] }],
    }).options;
    expect(product).toMatchObject({ stockLevel: null, fulfillment: null });
  });

  it("summarizes availability as counts only", () => {
    const { options } = mapProducts({
      data: [
        BUTTER,
        { ...BUTTER, items: [{ inventory: { stockLevel: "TEMPORARILY_OUT_OF_STOCK" } }] },
        { ...BUTTER, items: [{}] },
      ],
    });
    expect(summarizeAvailability({ a: { options, total: 3 } })).toBe(
      "3 products, stock HIGH 0, LOW 1, OUT 1, none 1, curbside 1, delivery 0, instore 1, no fulfillment 2"
    );
  });
});

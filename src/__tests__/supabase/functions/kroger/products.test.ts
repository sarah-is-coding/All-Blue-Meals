// @vitest-environment node
import { KROGER_BUSY } from "../../../../../supabase/functions/kroger/krogerClient.ts";
import {
  fallbackTerms,
  mapProducts,
  matchProducts,
  pickImageUrl,
  productById,
  productOptionsPage,
  singular,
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
          imageUrl: null,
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
    expect(url.searchParams.get("filter.limit")).toBe("10");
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
        { key: "b", term: "milk" },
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
});

describe("fallbackTerms", () => {
  it("tries the singular first, then the last two words, then the last word", () => {
    expect(fallbackTerms("oyster mushrooms")).toEqual(["oyster mushroom", "mushrooms"]);
    expect(fallbackTerms("refrigerated three cheese tortellini")).toEqual(["cheese tortellini", "tortellini"]);
    expect(fallbackTerms("flat-leaf parsley")).toEqual(["parsley"]);
    expect(fallbackTerms("cherry tomatoes")).toEqual(["cherry tomato", "tomatoes"]);
  });

  it("has nothing to try for one singular word, or words too short to search", () => {
    expect(fallbackTerms("asparagus")).toEqual([]);
    expect(fallbackTerms("bok ch")).toEqual([]);
  });

  it("makes words singular", () => {
    expect(["mushrooms", "tomatoes", "berries", "peaches", "glass", "asparagus", "hummus", "gas"].map(singular)).toEqual([
      "mushroom",
      "tomato",
      "berry",
      "peach",
      "glass",
      "asparagus",
      "hummus",
      "gas",
    ]);
  });
});

describe("matchProducts: retrying shorter terms", () => {
  const getAppToken = () => Promise.resolve("tok");
  const empty = () => new Response(JSON.stringify({ data: [], meta: { pagination: { total: 0 } } }));
  const termOf = (call: Parameters<typeof fetch>) => new URL(String(call[0])).searchParams.get("filter.term");

  it("retries with a shorter term when nothing matched, and says which found it", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce(answer([BUTTER], 8));

    const matches = await matchProducts("01400943", [{ key: "0", term: "oyster mushrooms" }], getAppToken, fetchFn);

    expect(fetchFn.mock.calls.map(termOf)).toEqual(["oyster mushrooms", "oyster mushroom"]);
    expect(matches["0"]).toMatchObject({ total: 8, searchedTerm: "oyster mushroom" });
  });

  it("makes at most three more searches, and none when the name matched", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockImplementation(async () => empty());
    // Tries "fresh cheese tortellini pack", "tortellini packs", "packs".
    await matchProducts("01400943", [{ key: "0", term: "fresh cheese tortellini packs" }], getAppToken, fetchFn);
    expect(fetchFn).toHaveBeenCalledTimes(4);

    const found = vi.fn<typeof fetch>().mockImplementation(async () => answer([BUTTER]));
    const matches = await matchProducts("01400943", [{ key: "0", term: "flat-leaf parsley" }], getAppToken, found);
    expect(found).toHaveBeenCalledTimes(1);
    expect(matches["0"]?.searchedTerm).toBeUndefined();
  });
});

describe("pickImageUrl", () => {
  const image = (perspective: string, featured: boolean, size: string, url: string) => ({
    perspective,
    featured,
    sizes: [{ size, url }],
  });

  it("takes the featured photo at a card size, preferring medium", () => {
    expect(
      pickImageUrl([
        image("back", false, "medium", "https://www.kroger.com/back.jpg"),
        {
          perspective: "front",
          featured: true,
          sizes: [
            { size: "xlarge", url: "https://www.kroger.com/xl.jpg" },
            { size: "small", url: "https://www.kroger.com/small.jpg" },
            { size: "medium", url: "https://www.kroger.com/medium.jpg" },
          ],
        },
      ])
    ).toBe("https://www.kroger.com/medium.jpg");
  });

  it("falls back to the front view, then any view, and a smaller size", () => {
    expect(pickImageUrl([image("front", false, "thumbnail", "https://www.kroger.com/t.jpg")])).toBe(
      "https://www.kroger.com/t.jpg"
    );
  });

  it("passes on only Kroger's own https URLs", () => {
    expect(pickImageUrl([image("front", true, "medium", "https://evil.example/x.jpg")])).toBeNull();
    expect(pickImageUrl([image("front", true, "medium", "http://www.kroger.com/x.jpg")])).toBeNull();
    expect(pickImageUrl([image("front", true, "xlarge", "https://www.kroger.com/x.jpg")])).toBeNull();
    expect(pickImageUrl("nope")).toBeNull();
  });
});

describe("productOptionsPage", () => {
  it("loads the next page of a term's products at the store", async () => {
    const products = Array.from({ length: 25 }, (_, i) => ({ ...BUTTER, productId: `p${i}` }));
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(answer(products, 40));

    const page = await productOptionsPage("01400943", "butter", 10, () => Promise.resolve("tok"), fetchFn);

    expect(page.options).toHaveLength(20);
    expect(page.total).toBe(40);
    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.searchParams.get("filter.start")).toBe("10");
    expect(url.searchParams.get("filter.limit")).toBe("20");
    expect(url.searchParams.get("filter.term")).toBe("butter");
  });
});

describe("remembered picks", () => {
  const getAppToken = () => Promise.resolve("tok");
  const one = (product: unknown) => new Response(JSON.stringify({ data: product }));

  it("looks a pick up by its id at the store", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(one(BUTTER));
    await expect(productById("01400943", "0001111089308", getAppToken, fetchFn)).resolves.toMatchObject({
      productId: "0001111089308",
    });
    const url = new URL(String(fetchFn.mock.calls[0]?.[0]));
    expect(url.pathname).toBe("/v1/products/0001111089308");
    expect(url.searchParams.get("filter.locationId")).toBe("01400943");
  });

  it("uses the pick instead of searching, marked as picked", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(one(BUTTER));
    const matches = await matchProducts(
      "01400943",
      [{ key: "0", term: "butter", productId: "0001111089308" }],
      getAppToken,
      fetchFn
    );
    expect(matches["0"]).toMatchObject({ total: 1, picked: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("falls back to the name search when the store doesn't have the pick, and says so", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 404 }))
      .mockResolvedValueOnce(answer([BUTTER], 7));
    const matches = await matchProducts("01400943", [{ key: "0", term: "butter", productId: "999" }], getAppToken, fetchFn);
    expect(matches["0"]).toMatchObject({ total: 7, pickMissing: true });
    expect(matches["0"]?.picked).toBeUndefined();
  });
});

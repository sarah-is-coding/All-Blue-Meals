import {
  readAuthorizeUrlResponse,
  readConnectionResponse,
  readMatchesResponse,
  readOptionsPageResponse,
  readStoresResponse,
} from "../../../../features/kroger/utils/krogerResponses";

describe("readStoresResponse", () => {
  it("reads the stores", () => {
    expect(
      readStoresResponse({ stores: [{ locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave" }] })
    ).toEqual([{ locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave" }]);
  });

  it("leaves out malformed stores and fills a missing address", () => {
    expect(
      readStoresResponse({
        stores: [{ locationId: "", name: "x" }, { locationId: "1", name: 2 }, null, { locationId: "7", name: "Ralphs" }],
      })
    ).toEqual([{ locationId: "7", name: "Ralphs", address: "" }]);
  });

  it.each([null, "stores", {}, { stores: {} }])("is empty for %j", (data) => {
    expect(readStoresResponse(data)).toEqual([]);
  });
});

describe("readConnectionResponse", () => {
  it("reads a connection", () => {
    expect(readConnectionResponse({ connected: true, connectedAt: "2026-12-07T00:00:00Z" })).toEqual({
      connected: true,
      connectedAt: "2026-12-07T00:00:00Z",
    });
  });

  it.each([null, {}, { connected: "yes" }, { connected: false, connectedAt: "x" }])("reads %j as not connected", (data) => {
    expect(readConnectionResponse(data)).toEqual({ connected: false, connectedAt: null });
  });
});

describe("readAuthorizeUrlResponse", () => {
  it("accepts only Kroger's own sign-in page", () => {
    const url = "https://api.kroger.com/v1/connect/oauth2/authorize?client_id=x";
    expect(readAuthorizeUrlResponse({ url })).toBe(url);
    expect(() => readAuthorizeUrlResponse({ url: "https://evil.example/?api.kroger.com" })).toThrow();
    expect(() => readAuthorizeUrlResponse({ url: "https://api.kroger.com.evil.example/" })).toThrow();
    expect(() => readAuthorizeUrlResponse(null)).toThrow();
  });
});

describe("readMatchesResponse", () => {
  const BUTTER = {
    productId: "1",
    upc: "0001",
    description: "Kroger Butter",
    brand: "Kroger",
    size: "1 lb",
    regularPrice: 4.29,
    salePrice: null,
  };
  const READ = { ...BUTTER, stockLevel: null, availableFor: null, imageUrl: null };

  it("reads matches by key, dropping malformed products", () => {
    expect(
      readMatchesResponse({ matches: { "0": { options: [BUTTER, { productId: "" }], total: 9 }, "1": "nope" } })
    ).toEqual({ "0": { options: [READ], total: 9 } });
  });

  it("reads stock, pickup (Kroger's curbside) and delivery, and the shorter term searched", () => {
    expect(
      readMatchesResponse({
        matches: {
          a: {
            options: [{ ...BUTTER, stockLevel: "LOW", fulfillment: { curbside: true, delivery: false, instore: false } }],
            total: 1,
            searchedTerm: "parsley",
          },
        },
      })
    ).toEqual({
      a: {
        options: [{ ...BUTTER, stockLevel: "LOW", availableFor: { pickup: true, delivery: false }, imageUrl: null }],
        total: 1,
        searchedTerm: "parsley",
      },
    });
  });

  it("treats odd prices as none and a short total as the option count", () => {
    expect(
      readMatchesResponse({ matches: { a: { options: [{ ...BUTTER, regularPrice: "4.29", salePrice: -1 }], total: 0 } } })
    ).toEqual({ a: { options: [{ ...READ, regularPrice: null, salePrice: null }], total: 1 } });
  });

  it.each([null, {}, { matches: [] }])("is empty for %j", (data) => {
    expect(readMatchesResponse(data)).toEqual({});
  });
});

describe("readOptionsPageResponse", () => {
  const PRODUCT = { productId: "1", upc: "0001", description: "Kroger Butter", brand: "", size: "" };

  it("reads a page of products, keeping only Kroger's own photos", () => {
    expect(
      readOptionsPageResponse({
        options: [
          { ...PRODUCT, imageUrl: "https://www.kroger.com/product/images/medium/front/0001" },
          { ...PRODUCT, productId: "2", imageUrl: "https://evil.example/x.jpg" },
        ],
        total: 30,
      })
    ).toMatchObject({
      options: [{ imageUrl: "https://www.kroger.com/product/images/medium/front/0001" }, { imageUrl: null }],
      total: 30,
    });
  });

  it("is an empty page for anything else", () => {
    expect(readOptionsPageResponse(null)).toEqual({ options: [], total: 0 });
  });
});

describe("readMatchesResponse: picks", () => {
  it("reads whether a match is the user's remembered pick, or the pick was missing", () => {
    const PRODUCT = { productId: "1", upc: "0001", description: "Plugra Butter", brand: "", size: "" };
    expect(
      readMatchesResponse({
        matches: { a: { options: [PRODUCT], total: 1, picked: true }, b: { options: [], total: 0, pickMissing: true } },
      })
    ).toMatchObject({ a: { picked: true }, b: { pickMissing: true } });
  });
});

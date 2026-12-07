// @vitest-environment node
import { parseKrogerRequest } from "../../../../../supabase/functions/kroger/request.ts";

const CALLBACK = "https://www.allbluemeals.com/kroger/callback";
const ALLOWED = [CALLBACK];
const STATE = "abcdefghijklmnop0123_-";
const parse = (body: unknown) => parseKrogerRequest(body, ALLOWED);

describe("parseKrogerRequest", () => {
  it("accepts a store search by 5-digit ZIP code, trimmed", () => {
    expect(parse({ action: "locations", zipCode: " 45209 " })).toEqual({ action: "locations", zipCode: "45209" });
  });

  it.each([undefined, 45209, "4520", "452091", "45-09", "abcde"])("rejects the ZIP code %j", (zipCode) => {
    expect(parse({ action: "locations", zipCode })).toEqual({ error: "Enter a 5-digit ZIP code." });
  });

  it("accepts a sign-in start for a registered callback and a random state", () => {
    expect(parse({ action: "authorize-url", redirectUri: CALLBACK, state: STATE })).toEqual({
      action: "authorize-url",
      redirectUri: CALLBACK,
      state: STATE,
    });
  });

  it("refuses a callback that isn't registered, or a weak state", () => {
    expect(parse({ action: "authorize-url", redirectUri: "https://evil.example/kroger/callback", state: STATE })).toEqual({
      error: "This site can't connect to Kroger.",
    });
    expect(parse({ action: "authorize-url", redirectUri: CALLBACK, state: "short" })).toHaveProperty("error");
    expect(parse({ action: "authorize-url", redirectUri: CALLBACK, state: `${STATE}&x=1` })).toHaveProperty("error");
  });

  it("accepts Kroger's code for a registered callback", () => {
    expect(parse({ action: "connect", code: "Ab3-9.x~", redirectUri: CALLBACK })).toEqual({
      action: "connect",
      code: "Ab3-9.x~",
      redirectUri: CALLBACK,
    });
    expect(parse({ action: "connect", code: "has space", redirectUri: CALLBACK })).toHaveProperty("error");
    expect(parse({ action: "connect", code: "abc", redirectUri: "http://localhost:3000/kroger/callback" })).toHaveProperty(
      "error"
    );
  });

  it("accepts status and disconnect, which need nothing else", () => {
    expect(parse({ action: "status" })).toEqual({ action: "status" });
    expect(parse({ action: "disconnect", userId: "someone-else" })).toEqual({ action: "disconnect" });
  });

  it.each([null, "locations", [], {}, { action: "delete-everything" }])("rejects the body %j", (body) => {
    expect(parse(body)).toHaveProperty("error");
  });

  it("accepts a products sync with keys and terms for a store", () => {
    expect(
      parse({ action: "products", locationId: "01400943", items: [{ key: "0", term: " butter " }, { key: "1", term: "" }] })
    ).toEqual({
      action: "products",
      locationId: "01400943",
      items: [
        { key: "0", term: "butter" },
        { key: "1", term: "" },
      ],
    });
  });

  it("refuses a sync without a store, without items, with too many, or with odd keys", () => {
    expect(parse({ action: "products", locationId: "", items: [{ key: "0", term: "x" }] })).toHaveProperty("error");
    expect(parse({ action: "products", locationId: "01400943", items: [] })).toHaveProperty("error");
    const many = Array.from({ length: 61 }, (_, i) => ({ key: String(i), term: "milk" }));
    expect(parse({ action: "products", locationId: "01400943", items: many })).toEqual({
      error: "Kroger can match up to 60 items at a time.",
    });
    expect(parse({ action: "products", locationId: "01400943", items: [{ key: "a b", term: "x" }] })).toHaveProperty(
      "error"
    );
  });

  it("accepts a page of product options for a term from a start", () => {
    expect(parse({ action: "product-options", locationId: "01400943", term: " butter ", start: 5 })).toEqual({
      action: "product-options",
      locationId: "01400943",
      term: "butter",
      start: 5,
    });
    expect(parse({ action: "product-options", locationId: "01400943", term: "ab", start: 0 })).toEqual({
      error: "Type at least 3 letters to search Kroger.",
    });
    expect(parse({ action: "product-options", locationId: "01400943", term: "butter", start: 251 })).toHaveProperty(
      "error"
    );
    expect(parse({ action: "product-options", locationId: "01400943", term: "butter", start: "5" })).toHaveProperty(
      "error"
    );
  });

  it("accepts a remembered product id with an item, digits only", () => {
    expect(
      parse({ action: "products", locationId: "01400943", items: [{ key: "0", term: "butter", productId: "0001111089308" }] })
    ).toEqual({
      action: "products",
      locationId: "01400943",
      items: [{ key: "0", term: "butter", productId: "0001111089308" }],
    });
    expect(
      parse({ action: "products", locationId: "01400943", items: [{ key: "0", term: "butter", productId: "../x" }] })
    ).toHaveProperty("error");
  });

  it("accepts adding UPCs and quantities to the cart, for pickup or delivery", () => {
    expect(parse({ action: "cart-add", fulfillment: "delivery", items: [{ upc: "0001111089308", quantity: 2 }] })).toEqual({
      action: "cart-add",
      modality: "DELIVERY",
      items: [{ upc: "0001111089308", quantity: 2 }],
    });
  });

  it("refuses a cart without a fulfillment, items, or with odd UPCs or quantities", () => {
    expect(parse({ action: "cart-add", items: [{ upc: "1", quantity: 1 }] })).toHaveProperty("error");
    expect(parse({ action: "cart-add", fulfillment: "pickup", items: [] })).toHaveProperty("error");
    expect(parse({ action: "cart-add", fulfillment: "pickup", items: [{ upc: "abc", quantity: 1 }] })).toHaveProperty(
      "error"
    );
    expect(parse({ action: "cart-add", fulfillment: "pickup", items: [{ upc: "1", quantity: 100 }] })).toEqual({
      error: "Quantities go from 1 to 99.",
    });
    expect(parse({ action: "cart-add", fulfillment: "pickup", items: [{ upc: "1", quantity: 1.5 }] })).toHaveProperty(
      "error"
    );
  });
});

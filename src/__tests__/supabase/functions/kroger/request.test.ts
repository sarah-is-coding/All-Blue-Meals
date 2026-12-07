// @vitest-environment node
import { parseKrogerRequest } from "../../../../../supabase/functions/kroger/request.ts";

describe("parseKrogerRequest", () => {
  it("accepts a store search by 5-digit ZIP code, trimmed", () => {
    expect(parseKrogerRequest({ action: "locations", zipCode: " 45209 " })).toEqual({
      action: "locations",
      zipCode: "45209",
    });
  });

  it.each([undefined, 45209, "4520", "452091", "45-09", "abcde"])("rejects the ZIP code %j", (zipCode) => {
    expect(parseKrogerRequest({ action: "locations", zipCode })).toEqual({ error: "Enter a 5-digit ZIP code." });
  });

  it.each([null, "locations", [], {}, { action: "delete-everything" }])("rejects the body %j", (body) => {
    expect(parseKrogerRequest(body)).toHaveProperty("error");
  });
});

import {
  readAuthorizeUrlResponse,
  readConnectionResponse,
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

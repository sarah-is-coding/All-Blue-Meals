import { readStoresResponse } from "../../../../features/kroger/utils/krogerResponses";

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

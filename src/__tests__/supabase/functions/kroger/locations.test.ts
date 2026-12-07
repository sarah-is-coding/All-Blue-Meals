// @vitest-environment node
import { findStoresNear, mapLocations } from "../../../../../supabase/functions/kroger/locations.ts";

const HYDE_PARK = {
  locationId: "01400943",
  chain: "KROGER",
  name: "Kroger Hyde Park",
  address: { addressLine1: "3760 Paxton Ave", city: "Cincinnati", state: "OH", zipCode: "45209" },
  hours: { open24: false },
};

describe("mapLocations", () => {
  it("keeps the id, name, and a one-line address", () => {
    expect(mapLocations({ data: [HYDE_PARK] })).toEqual([
      { locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave, Cincinnati, OH 45209" },
    ]);
  });

  it("drops stores without a usable id or name, and copes with a missing address", () => {
    expect(
      mapLocations({
        data: [
          { ...HYDE_PARK, locationId: "" },
          { ...HYDE_PARK, locationId: "01 4/00" },
          { ...HYDE_PARK, name: 7 },
          { locationId: "70300022", name: "Ralphs Silver Lake" },
          "nope",
        ],
      })
    ).toEqual([{ locationId: "70300022", name: "Ralphs Silver Lake", address: "" }]);
  });

  it.each([null, {}, { data: "x" }])("is empty for an answer without stores (%j)", (body) => {
    expect(mapLocations(body)).toEqual([]);
  });
});

describe("findStoresNear", () => {
  it("searches near the ZIP code and maps the answer", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ data: [HYDE_PARK] })));

    const stores = await findStoresNear("45209", () => Promise.resolve("tok"), fetchFn);

    expect(stores).toHaveLength(1);
    const url = new URL(String(fetchFn.mock.calls[0][0]));
    expect(url.pathname).toBe("/v1/locations");
    expect(url.searchParams.get("filter.zipCode.near")).toBe("45209");
    expect(url.searchParams.get("filter.limit")).toBe("10");
  });
});

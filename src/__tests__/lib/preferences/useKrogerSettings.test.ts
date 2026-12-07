import { useKrogerSettings } from "../../../lib/preferences/useKrogerSettings";
import { renderHookWithProviders } from "../../utils/renderWithProviders";

describe("useKrogerSettings", () => {
  it("is not set up without a store", () => {
    const { result } = renderHookWithProviders(() => useKrogerSettings());
    expect(result.current).toEqual({ store: null, fulfillment: "pickup", isSetUp: false });
  });

  it("is set up with a store", () => {
    const store = { locationId: "01400943", name: "Kroger Hyde Park" };
    const { result } = renderHookWithProviders(() => useKrogerSettings(), {
      preferences: { kroger: { store, fulfillment: "delivery" } },
    });
    expect(result.current).toEqual({ store, fulfillment: "delivery", isSetUp: true });
  });
});

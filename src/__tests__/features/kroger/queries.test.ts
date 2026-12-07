import { waitFor } from "@testing-library/react";
import { useKrogerStoreSearch } from "../../../features/kroger/queries";
import { renderHookWithProviders } from "../../utils/renderWithProviders";

vi.mock("../../../features/kroger/api", () => ({
  searchKrogerStores: vi.fn(),
}));

import { searchKrogerStores } from "../../../features/kroger/api";

const HYDE_PARK = { locationId: "01400943", name: "Kroger Hyde Park", address: "" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(searchKrogerStores).mockResolvedValue([HYDE_PARK]);
});

describe("useKrogerStoreSearch", () => {
  it("searches nothing until there's a ZIP code", () => {
    const { result } = renderHookWithProviders(() => useKrogerStoreSearch(null));
    expect(result.current).toEqual({ stores: null, searching: false, error: null });
    expect(searchKrogerStores).not.toHaveBeenCalled();
  });

  it("finds stores for the ZIP code, and reuses them for the same ZIP code", async () => {
    const { result, rerender } = renderHookWithProviders(({ zip }: { zip: string | null }) => useKrogerStoreSearch(zip), {
      initialProps: { zip: "45209" as string | null },
    });

    await waitFor(() => expect(result.current.stores).toEqual([HYDE_PARK]));
    rerender({ zip: null });
    rerender({ zip: "45209" });
    expect(result.current.stores).toEqual([HYDE_PARK]);
    expect(searchKrogerStores).toHaveBeenCalledTimes(1);
  });

  it("reports a failed search", async () => {
    vi.mocked(searchKrogerStores).mockRejectedValue(new Error("Kroger isn't available right now."));
    const { result } = renderHookWithProviders(() => useKrogerStoreSearch("45209"));

    await waitFor(() => expect(result.current.error).toBe("Kroger isn't available right now."), { timeout: 3000 });
    expect(result.current.stores).toBeNull();
  });
});

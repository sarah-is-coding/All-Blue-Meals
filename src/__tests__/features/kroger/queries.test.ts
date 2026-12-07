import { waitFor } from "@testing-library/react";
import {
  useConnectKroger,
  useDisconnectKroger,
  useKrogerConnection,
  useKrogerProductMatches,
  useKrogerProductOptions,
  useKrogerStoreSearch,
  useSaveKrogerPick,
  useStartKrogerSignIn,
  useStartKrogerSync,
} from "../../../features/kroger/queries";
import { readPendingSignIn } from "../../../features/kroger/utils/krogerSignIn";
import { renderHookWithProviders, TEST_USER_ID } from "../../utils/renderWithProviders";

vi.mock("../../../features/kroger/api", () => ({
  searchKrogerStores: vi.fn(),
  getKrogerConnection: vi.fn(),
  getKrogerSignInUrl: vi.fn(),
  connectKroger: vi.fn(),
  disconnectKroger: vi.fn(),
  matchKrogerProducts: vi.fn(),
  getKrogerProductOptions: vi.fn(),
  listKrogerPicks: vi.fn(),
  saveKrogerPick: vi.fn(),
}));

import {
  connectKroger,
  disconnectKroger,
  getKrogerConnection,
  getKrogerProductOptions,
  getKrogerSignInUrl,
  listKrogerPicks,
  matchKrogerProducts,
  saveKrogerPick,
  searchKrogerStores,
} from "../../../features/kroger/api";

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

describe("Kroger account hooks", () => {
  const CONNECTED = { connected: true, connectedAt: "2026-12-07T00:00:00Z" };

  it("checks the connection, and caches what connecting and disconnecting confirm", async () => {
    vi.mocked(getKrogerConnection).mockResolvedValue({ connected: false, connectedAt: null });
    vi.mocked(connectKroger).mockResolvedValue(CONNECTED);
    vi.mocked(disconnectKroger).mockResolvedValue({ connected: false, connectedAt: null });
    const { result } = renderHookWithProviders(() => ({
      status: useKrogerConnection(),
      connect: useConnectKroger(),
      disconnect: useDisconnectKroger(),
    }));

    await waitFor(() => expect(result.current.status.connection).toEqual({ connected: false, connectedAt: null }));

    result.current.connect.mutate("code-1");
    await waitFor(() => expect(result.current.status.connection).toEqual(CONNECTED));
    expect(connectKroger).toHaveBeenCalledWith("code-1", `${window.location.origin}/kroger/callback`);

    result.current.disconnect.mutate();
    await waitFor(() => expect(result.current.status.connection?.connected).toBe(false));
    expect(getKrogerConnection).toHaveBeenCalledTimes(1);
  });

  it("doesn't check the connection when not shown", () => {
    renderHookWithProviders(() => useKrogerConnection({ enabled: false }));
    expect(getKrogerConnection).not.toHaveBeenCalled();
  });

  it("starting sign-in remembers a state and where to return, then gives Kroger's page", async () => {
    vi.mocked(getKrogerSignInUrl).mockResolvedValue("https://api.kroger.com/v1/connect/oauth2/authorize");
    const { result } = renderHookWithProviders(() => useStartKrogerSignIn());

    result.current.mutate("/grocery");

    await waitFor(() => expect(result.current.data).toBe("https://api.kroger.com/v1/connect/oauth2/authorize"));
    const pending = readPendingSignIn();
    expect(pending?.returnTo).toBe("/grocery");
    expect(getKrogerSignInUrl).toHaveBeenCalledWith(`${window.location.origin}/kroger/callback`, pending?.state);
  });
});

describe("useKrogerProductMatches", () => {
  const match = (description: string) => ({
    options: [
      {
        productId: "p",
        upc: "1",
        description,
        brand: "",
        size: "",
        regularPrice: 1,
        salePrice: null,
        stockLevel: null,
        availableFor: null,
        imageUrl: null,
      },
    ],
    total: 4,
  });

  it("matches nothing until asked", () => {
    const { result } = renderHookWithProviders(() => useKrogerProductMatches("01400943", [{ term: "butter" }], false));
    expect(result.current.matches).toBeNull();
    expect(matchKrogerProducts).not.toHaveBeenCalled();
  });

  it("sends the terms keyed by position and returns matches in order, filling gaps", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({ "0": match("Butter") });
    const { result } = renderHookWithProviders(() =>
      useKrogerProductMatches("01400943", [{ term: "butter" }, { term: "saffron", productId: "0001" }], true)
    );

    await waitFor(() => expect(result.current.matches).not.toBeNull());
    expect(result.current.matches).toEqual([match("Butter"), { options: [], total: 0 }]);
    expect(matchKrogerProducts).toHaveBeenCalledWith("01400943", [
      { key: "0", term: "butter" },
      { key: "1", term: "saffron", productId: "0001" },
    ]);
  });

  it("matches only the first 60 items and says so", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({});
    const terms = Array.from({ length: 61 }, (_, i) => ({ term: `item ${i}` }));
    const { result } = renderHookWithProviders(() => useKrogerProductMatches("01400943", terms, true));

    await waitFor(() => expect(result.current.matches).toHaveLength(60));
    expect(result.current.truncated).toBe(true);
    expect(vi.mocked(matchKrogerProducts).mock.calls[0]?.[1]).toHaveLength(60);
  });
});

describe("useKrogerProductOptions", () => {
  const productNamed = (productId: string) => ({
    productId,
    upc: "1",
    description: productId,
    brand: "",
    size: "",
    regularPrice: 1,
    salePrice: null,
    stockLevel: null,
    availableFor: null,
    imageUrl: null,
  });
  const page = (ids: string[], total: number) => ({ options: ids.map(productNamed), total });

  it("starts from the sync's matches and loads the next page after them", async () => {
    vi.mocked(getKrogerProductOptions).mockResolvedValue(page(["e", "f", "a"], 20));
    const { result } = renderHookWithProviders(() =>
      useKrogerProductOptions({
        locationId: "01400943",
        term: "butter",
        firstPage: page(["a", "b", "c", "d", "x"], 20),
        enabled: true,
      })
    );

    expect(result.current.products.map((p) => p.productId)).toEqual(["a", "b", "c", "d", "x"]);
    expect(getKrogerProductOptions).not.toHaveBeenCalled();
    expect(result.current.hasMore).toBe(true);

    result.current.loadMore();

    // Pages can overlap; each product shows once.
    await waitFor(() => expect(result.current.products.map((p) => p.productId)).toEqual(["a", "b", "c", "d", "x", "e", "f"]));
    expect(getKrogerProductOptions).toHaveBeenCalledWith("01400943", "butter", 5);
  });

  it("searches a typed term from the start, and stops when Kroger has no more", async () => {
    vi.mocked(getKrogerProductOptions).mockResolvedValue(page(["s1", "s2"], 2));
    const { result } = renderHookWithProviders(() =>
      useKrogerProductOptions({ locationId: "01400943", term: "plugra", enabled: true })
    );

    await waitFor(() => expect(result.current.products).toHaveLength(2));
    expect(getKrogerProductOptions).toHaveBeenCalledWith("01400943", "plugra", 0);
    expect(result.current.hasMore).toBe(false);
  });

  it("doesn't search fewer than 3 letters", () => {
    const { result } = renderHookWithProviders(() =>
      useKrogerProductOptions({ locationId: "01400943", term: "pl", enabled: true })
    );
    expect(result.current.products).toEqual([]);
    expect(getKrogerProductOptions).not.toHaveBeenCalled();
  });

  it("stops loading at about 50 products, saying Kroger has more", async () => {
    const ids = (from: number, count: number) => Array.from({ length: count }, (_, i) => `p${from + i}`);
    vi.mocked(getKrogerProductOptions)
      .mockResolvedValueOnce(page(ids(10, 20), 476))
      .mockResolvedValueOnce(page(ids(30, 20), 476));
    const { result } = renderHookWithProviders(() =>
      useKrogerProductOptions({ locationId: "01400943", term: "garlic", firstPage: page(ids(0, 10), 476), enabled: true })
    );

    result.current.loadMore();
    await waitFor(() => expect(result.current.products).toHaveLength(30));
    result.current.loadMore();
    await waitFor(() => expect(result.current.products).toHaveLength(50));

    expect(vi.mocked(getKrogerProductOptions).mock.calls.map((call) => call[2])).toEqual([10, 30]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.stoppedEarly).toBe(true);
  });
});

describe("remembered picks", () => {
  const PICK = {
    ingredientId: "i-butter",
    productId: "0001",
    upc: "0001",
    description: "Plugra Butter",
    size: "8 oz",
    quantity: 2,
  };

  it("starting a sync loads the user's picks for the list's ingredients", async () => {
    vi.mocked(listKrogerPicks).mockResolvedValue([PICK]);
    const { result } = renderHookWithProviders(() => useStartKrogerSync());

    result.current.mutate(["i-butter", "i-flour"]);

    await waitFor(() => expect(result.current.data).toEqual([PICK]));
    expect(listKrogerPicks).toHaveBeenCalledWith(TEST_USER_ID, ["i-butter", "i-flour"]);
  });

  it("saves a pick for the user", async () => {
    vi.mocked(saveKrogerPick).mockResolvedValue(PICK);
    const { result } = renderHookWithProviders(() => useSaveKrogerPick());
    const product = { productId: "0001", upc: "0001", description: "Plugra Butter", size: "8 oz" };

    result.current.mutate({ ingredientId: "i-butter", product, quantity: 2 });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(saveKrogerPick).toHaveBeenCalledWith(TEST_USER_ID, "i-butter", product, 2);
  });
});

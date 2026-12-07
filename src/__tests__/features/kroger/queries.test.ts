import { waitFor } from "@testing-library/react";
import {
  useConnectKroger,
  useDisconnectKroger,
  useKrogerConnection,
  useKrogerProductMatches,
  useKrogerStoreSearch,
  useStartKrogerSignIn,
} from "../../../features/kroger/queries";
import { readPendingSignIn } from "../../../features/kroger/utils/krogerSignIn";
import { renderHookWithProviders } from "../../utils/renderWithProviders";

vi.mock("../../../features/kroger/api", () => ({
  searchKrogerStores: vi.fn(),
  getKrogerConnection: vi.fn(),
  getKrogerSignInUrl: vi.fn(),
  connectKroger: vi.fn(),
  disconnectKroger: vi.fn(),
  matchKrogerProducts: vi.fn(),
}));

import {
  connectKroger,
  disconnectKroger,
  getKrogerConnection,
  getKrogerSignInUrl,
  matchKrogerProducts,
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
      },
    ],
    total: 4,
  });

  it("matches nothing until asked", () => {
    const { result } = renderHookWithProviders(() => useKrogerProductMatches("01400943", ["butter"], false));
    expect(result.current.matches).toBeNull();
    expect(matchKrogerProducts).not.toHaveBeenCalled();
  });

  it("sends the terms keyed by position and returns matches in order, filling gaps", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({ "0": match("Butter") });
    const { result } = renderHookWithProviders(() => useKrogerProductMatches("01400943", ["butter", "saffron"], true));

    await waitFor(() => expect(result.current.matches).not.toBeNull());
    expect(result.current.matches).toEqual([match("Butter"), { options: [], total: 0 }]);
    expect(matchKrogerProducts).toHaveBeenCalledWith("01400943", [
      { key: "0", term: "butter" },
      { key: "1", term: "saffron" },
    ]);
  });

  it("matches only the first 60 items and says so", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({});
    const terms = Array.from({ length: 61 }, (_, i) => `item ${i}`);
    const { result } = renderHookWithProviders(() => useKrogerProductMatches("01400943", terms, true));

    await waitFor(() => expect(result.current.matches).toHaveLength(60));
    expect(result.current.truncated).toBe(true);
    expect(vi.mocked(matchKrogerProducts).mock.calls[0]?.[1]).toHaveLength(60);
  });
});

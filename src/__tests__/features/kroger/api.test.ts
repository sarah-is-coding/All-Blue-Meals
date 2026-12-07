import { FunctionsHttpError } from "@supabase/functions-js";
import {
  connectKroger,
  disconnectKroger,
  getKrogerConnection,
  getKrogerProductOptions,
  getKrogerSignInUrl,
  matchKrogerProducts,
  searchKrogerStores,
} from "../../../features/kroger/api";

vi.mock("../../../lib/supabaseClient", () => ({
  supabase: { functions: { invoke: vi.fn() } },
}));

import { supabase } from "../../../lib/supabaseClient";

const invoke = vi.mocked(supabase.functions.invoke);
const answer = (data: unknown) => invoke.mockResolvedValue({ data, error: null, response: undefined });
const CALLBACK = "http://localhost:5173/kroger/callback";

beforeEach(() => vi.clearAllMocks());

describe("searchKrogerStores", () => {
  it("asks the kroger function for stores near the ZIP code and checks the answer", async () => {
    answer({ stores: [{ locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave" }, { bad: 1 }] });

    await expect(searchKrogerStores("45209")).resolves.toEqual([
      { locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave" },
    ]);
    expect(invoke).toHaveBeenCalledWith("kroger", { body: { action: "locations", zipCode: "45209" } });
  });

  it("throws the function's own message when it answers with an error", async () => {
    const response = new Response(JSON.stringify({ error: "Enter a 5-digit ZIP code." }), { status: 400 });
    invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(response), response });

    await expect(searchKrogerStores("4520")).rejects.toThrow("Enter a 5-digit ZIP code.");
  });
});

describe("Kroger account", () => {
  it("gets Kroger's sign-in page for the callback and state", async () => {
    answer({ url: "https://api.kroger.com/v1/connect/oauth2/authorize?state=s" });
    await expect(getKrogerSignInUrl(CALLBACK, "s")).resolves.toBe(
      "https://api.kroger.com/v1/connect/oauth2/authorize?state=s"
    );
    expect(invoke).toHaveBeenCalledWith("kroger", {
      body: { action: "authorize-url", redirectUri: CALLBACK, state: "s" },
    });
  });

  it("connects with Kroger's code", async () => {
    answer({ connected: true, connectedAt: "2026-12-07T00:00:00Z" });
    await expect(connectKroger("code-1", CALLBACK)).resolves.toEqual({
      connected: true,
      connectedAt: "2026-12-07T00:00:00Z",
    });
    expect(invoke).toHaveBeenCalledWith("kroger", { body: { action: "connect", code: "code-1", redirectUri: CALLBACK } });
  });

  it("checks and removes the connection", async () => {
    answer({ connected: false, connectedAt: null });
    await expect(getKrogerConnection()).resolves.toEqual({ connected: false, connectedAt: null });
    expect(invoke).toHaveBeenCalledWith("kroger", { body: { action: "status" } });

    await disconnectKroger();
    expect(invoke).toHaveBeenLastCalledWith("kroger", { body: { action: "disconnect" } });
  });
});

describe("matchKrogerProducts", () => {
  it("sends the store and the items' keys and terms, and checks the answer", async () => {
    answer({ matches: { "0": { options: [], total: 0 } } });

    await expect(matchKrogerProducts("01400943", [{ key: "0", term: "butter" }])).resolves.toEqual({
      "0": { options: [], total: 0 },
    });
    expect(invoke).toHaveBeenCalledWith("kroger", {
      body: { action: "products", locationId: "01400943", items: [{ key: "0", term: "butter" }] },
    });
  });
});

describe("getKrogerProductOptions", () => {
  it("asks for one page of a term's products from a start", async () => {
    answer({ options: [], total: 0 });
    await expect(getKrogerProductOptions("01400943", "butter", 5)).resolves.toEqual({ options: [], total: 0 });
    expect(invoke).toHaveBeenCalledWith("kroger", {
      body: { action: "product-options", locationId: "01400943", term: "butter", start: 5 },
    });
  });
});

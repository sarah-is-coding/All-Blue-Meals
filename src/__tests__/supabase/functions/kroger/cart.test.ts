// @vitest-environment node
import { addToCart, NOT_CONNECTED } from "../../../../../supabase/functions/kroger/cart.ts";
import { KROGER_BUSY } from "../../../../../supabase/functions/kroger/krogerClient.ts";

describe("addToCart", () => {
  it("puts the items in the user's cart with their pickup or delivery choice", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));

    await addToCart("user-token", [{ upc: "0001111089308", quantity: 2 }], "PICKUP", fetchFn);

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("https://api.kroger.com/v1/cart/add");
    expect(init?.method).toBe("PUT");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer user-token");
    expect(JSON.parse(String(init?.body))).toEqual({
      items: [{ upc: "0001111089308", quantity: 2, modality: "PICKUP" }],
    });
  });

  it("says to connect again when Kroger refuses the user's token", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(addToCart("old", [{ upc: "1", quantity: 1 }], "DELIVERY", fetchFn)).rejects.toMatchObject({
      message: NOT_CONNECTED,
      status: 409,
    });
  });

  it("says Kroger is busy when it rate limits", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 429 }));
    await expect(addToCart("t", [{ upc: "1", quantity: 1 }], "PICKUP", fetchFn)).rejects.toMatchObject({
      message: KROGER_BUSY,
    });
  });
});

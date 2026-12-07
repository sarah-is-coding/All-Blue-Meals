import { FunctionsHttpError } from "@supabase/functions-js";
import { searchKrogerStores } from "../../../features/kroger/api";

vi.mock("../../../lib/supabaseClient", () => ({
  supabase: { functions: { invoke: vi.fn() } },
}));

import { supabase } from "../../../lib/supabaseClient";

const invoke = vi.mocked(supabase.functions.invoke);

beforeEach(() => vi.clearAllMocks());

describe("searchKrogerStores", () => {
  it("asks the kroger function for stores near the ZIP code and checks the answer", async () => {
    invoke.mockResolvedValue({
      data: { stores: [{ locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave" }, { bad: 1 }] },
      error: null,
      response: undefined,
    });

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

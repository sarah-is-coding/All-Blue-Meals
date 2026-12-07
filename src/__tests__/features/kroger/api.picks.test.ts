import { listKrogerPicks, saveKrogerPick } from "../../../features/kroger/api";

vi.mock("../../../lib/supabaseClient", () => {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ["from", "select", "upsert", "eq", "in"]) {
    builder[method] = vi.fn().mockReturnValue(builder);
  }
  builder.returns = vi.fn().mockResolvedValue({ data: [], error: null });
  builder.single = vi.fn().mockResolvedValue({ data: null, error: null });
  return { supabase: builder };
});

import { supabase } from "../../../lib/supabaseClient";

const db = supabase as unknown as Record<string, ReturnType<typeof vi.fn>>;
const ROW = {
  ingredient_id: "i-butter",
  product_id: "0001",
  upc: "0001",
  description: "Plugra Butter",
  size: "8 oz",
  quantity: 2,
};
const PICK = { ingredientId: "i-butter", productId: "0001", upc: "0001", description: "Plugra Butter", size: "8 oz", quantity: 2 };

beforeEach(() => {
  vi.clearAllMocks();
  for (const method of ["from", "select", "upsert", "eq", "in"]) db[method]!.mockReturnValue(db);
  db.returns!.mockResolvedValue({ data: [ROW], error: null });
  db.single!.mockResolvedValue({ data: ROW, error: null });
});

describe("listKrogerPicks", () => {
  it("reads the user's picks for the ingredients and maps them", async () => {
    await expect(listKrogerPicks("user-1", ["i-butter", "i-flour"])).resolves.toEqual([PICK]);
    expect(db.from).toHaveBeenCalledWith("kroger_product_picks");
    expect(db.select).toHaveBeenCalledWith("ingredient_id,product_id,upc,description,size,quantity");
    expect(db.eq).toHaveBeenCalledWith("user_id", "user-1");
    expect(db.in).toHaveBeenCalledWith("ingredient_id", ["i-butter", "i-flour"]);
  });

  it("asks nothing for no ingredients", async () => {
    await expect(listKrogerPicks("user-1", [])).resolves.toEqual([]);
    expect(db.from).not.toHaveBeenCalled();
  });

  it("throws a friendly error", async () => {
    db.returns!.mockResolvedValue({ data: null, error: { message: "permission denied" } });
    await expect(listKrogerPicks("user-1", ["i-butter"])).rejects.toThrow("Couldn't load your Kroger picks.");
  });
});

describe("saveKrogerPick", () => {
  it("upserts the user's pick for the ingredient", async () => {
    const product = { productId: "0001", upc: "0001", description: "Plugra Butter", size: "8 oz" };
    await expect(saveKrogerPick("user-1", "i-butter", product, 2)).resolves.toEqual(PICK);
    expect(db.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: "user-1",
        ingredient_id: "i-butter",
        product_id: "0001",
        upc: "0001",
        description: "Plugra Butter",
        size: "8 oz",
        quantity: 2,
      }),
      { onConflict: "user_id,ingredient_id" }
    );
  });

  it("says the pick still applies to this list when it can't be saved", async () => {
    db.single!.mockResolvedValue({ data: null, error: { message: "violates check constraint" } });
    await expect(
      saveKrogerPick("user-1", "i-butter", { productId: "1", upc: "1", description: "x", size: "" }, 1)
    ).rejects.toThrow("It still applies to this list.");
  });
});

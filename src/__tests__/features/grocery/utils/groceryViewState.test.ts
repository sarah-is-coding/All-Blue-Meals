import {
  clearGroceryList,
  clearGroceryViewState,
  loadGroceryList,
  loadGroceryPicker,
  saveGroceryList,
  saveGroceryPicker,
  type SavedGroceryList,
} from "../../../../features/grocery/utils/groceryViewState";

const LIST: SavedGroceryList = {
  source: { kind: "saved_plan", planId: "plan-1", planLabel: "Lean week", startDate: "2026-04-06", endDate: "2026-04-12" },
  items: [
    {
      ingredientId: "i-olive",
      ingredientName: "olive oil",
      quantity: "2",
      unit: "tbsp",
      category: "produce",
      substitutes: ["avocado oil"],
    },
    { ingredientName: "salt", quantity: "", unit: "", category: null, substitutes: [] },
  ],
  builtAt: 1765000000000,
  checked: [1],
};

const store = (key: string, value: unknown) => window.localStorage.setItem(key, JSON.stringify(value));

describe("grocery list kept on this device", () => {
  it("reads back what was saved, for the same user", () => {
    saveGroceryList("user-1", LIST);
    expect(loadGroceryList("user-1")).toEqual(LIST);
  });

  it("is nothing when there's none, it belongs to another user, or it isn't JSON", () => {
    expect(loadGroceryList("user-1")).toBeNull();

    saveGroceryList("user-2", LIST);
    expect(loadGroceryList("user-1")).toBeNull();

    window.localStorage.setItem("planmymeals:grocery:list", "{not json");
    expect(loadGroceryList("user-1")).toBeNull();
  });

  it("is nothing when an item or the source doesn't check out", () => {
    store("planmymeals:grocery:list", { userId: "user-1", ...LIST, items: [{ ingredientName: 3 }] });
    expect(loadGroceryList("user-1")).toBeNull();

    store("planmymeals:grocery:list", { userId: "user-1", ...LIST, source: { kind: "range", startIso: "soon" } });
    expect(loadGroceryList("user-1")).toBeNull();

    store("planmymeals:grocery:list", {
      userId: "user-1",
      ...LIST,
      items: [{ ...LIST.items[0], category: "not_a_category" }],
    });
    expect(loadGroceryList("user-1")).toBeNull();
  });

  it("drops ticks that don't point at an item", () => {
    store("planmymeals:grocery:list", { userId: "user-1", ...LIST, checked: [0, 5, -1, 1.5, "1"] });
    expect(loadGroceryList("user-1")?.checked).toEqual([0]);
  });

  it("is forgotten when cleared", () => {
    saveGroceryList("user-1", LIST);
    clearGroceryList();
    expect(loadGroceryList("user-1")).toBeNull();
  });
});

describe("grocery picker kept on this device", () => {
  const PICKER = {
    tab: "saved" as const,
    range: { startIso: "2026-12-06", endIso: "2026-12-12" },
    selectedPlan: { id: "plan-1", savedName: "Lean week", startDate: "2026-04-06", endDate: "2026-04-12" },
  };

  it("reads back what was saved, for the same user only", () => {
    saveGroceryPicker("user-1", PICKER);
    expect(loadGroceryPicker("user-1")).toEqual(PICKER);
    expect(loadGroceryPicker("user-2")).toBeNull();
  });

  it("falls back to the calendar tab and no plan for odd values, and needs valid dates", () => {
    store("planmymeals:grocery:picker", { userId: "user-1", tab: "other", range: PICKER.range, selectedPlan: { id: 1 } });
    expect(loadGroceryPicker("user-1")).toEqual({ tab: "calendar", range: PICKER.range, selectedPlan: null });

    store("planmymeals:grocery:picker", { userId: "user-1", tab: "saved", range: { startIso: "x", endIso: "y" } });
    expect(loadGroceryPicker("user-1")).toBeNull();
  });

  it("clearGroceryViewState forgets the list and the picker", () => {
    saveGroceryList("user-1", LIST);
    saveGroceryPicker("user-1", PICKER);
    clearGroceryViewState();
    expect(loadGroceryList("user-1")).toBeNull();
    expect(loadGroceryPicker("user-1")).toBeNull();
  });
});

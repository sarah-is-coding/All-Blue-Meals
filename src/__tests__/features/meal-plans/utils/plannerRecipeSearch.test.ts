import { formatMealSlot, readPlannerRecipeSearch } from "../../../../features/meal-plans/utils/plannerRecipeSearch";

describe("formatMealSlot", () => {
  it("reads as a short day and the meal", () => {
    expect(formatMealSlot({ date: "2026-12-08", mealType: "dinner" })).toBe("Tue, Dec 8 · Dinner");
    expect(formatMealSlot({ date: "2026-01-05", mealType: "breakfast" })).toBe("Mon, Jan 5 · Breakfast");
  });
});

describe("readPlannerRecipeSearch", () => {
  const search = { slot: { date: "2026-12-08", mealType: "dinner" }, term: "taco", page: 2 };

  it("reads the search card to reopen from route state", () => {
    expect(readPlannerRecipeSearch({ recipeSearch: search })).toEqual(search);
  });

  it("defaults a missing term and page", () => {
    expect(readPlannerRecipeSearch({ recipeSearch: { slot: search.slot } })).toEqual({ ...search, term: "", page: 1 });
    expect(readPlannerRecipeSearch({ recipeSearch: { ...search, page: 0 } })?.page).toBe(1);
  });

  it.each([
    null,
    "x",
    {},
    { recipeSearch: null },
    { recipeSearch: { ...search, slot: { date: "Dec 8", mealType: "dinner" } } },
    { recipeSearch: { ...search, slot: { date: "2026-12-08", mealType: "brunch" } } },
  ])("is nothing for %j", (state) => {
    expect(readPlannerRecipeSearch(state)).toBeNull();
  });
});

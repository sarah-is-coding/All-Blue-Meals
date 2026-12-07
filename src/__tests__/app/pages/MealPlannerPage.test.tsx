import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import MealPlannerPage from "../../../app/pages/MealPlannerPage";
import { getWeekStartIso } from "../../../lib/utils/dates";
import { renderWithProviders } from "../../utils/renderWithProviders";

vi.mock("../../../features/meal-plans/api", () => ({
  listPlannedMealsBetween: vi.fn().mockResolvedValue([]),
  listPlannedMealsForWeek: vi.fn().mockResolvedValue([]),
  searchSavedMealPlans: vi.fn().mockResolvedValue([]),
  addPlannedMeal: vi.fn(),
}));

vi.mock("../../../features/recipes/api", () => ({
  listRecipes: vi.fn(),
}));

import { addPlannedMeal, listPlannedMealsForWeek } from "../../../features/meal-plans/api";
import { listRecipes } from "../../../features/recipes/api";

const T = { timeout: 1500 };
const THIS_WEEK = getWeekStartIso(new Date(), 0);

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  vi.mocked(listPlannedMealsForWeek).mockResolvedValue([]);
  vi.mocked(listRecipes).mockResolvedValue({
    recipes: [
      {
        id: "r1",
        title: "Chicken Tacos",
        description: null,
        prepMinutes: 10,
        cookMinutes: 20,
        tags: [],
        hasSource: false,
        rating: null,
        createdAt: "2026-01-01T00:00:00Z",
      },
    ],
    totalCount: 1,
  });
  vi.mocked(addPlannedMeal).mockResolvedValue({
    id: "meal-1",
    recipeId: "r1",
    recipeTitle: "Chicken Tacos",
    plannedFor: THIS_WEEK,
    mealType: "dinner",
    servingsOverride: null,
    recipeServings: 4,
    effectiveServings: 4,
  });
});

describe("Meal planner: finding a recipe for a slot", () => {
  it("walks it end to end: Search recipes, search, select, add, and the meal shows on the planner", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <MemoryRouter initialEntries={["/meal-plans"]}>
        <MealPlannerPage />
      </MemoryRouter>
    );

    const dinner = (await screen.findAllByRole("region", { name: /^Dinner on / }, T))[0]!;
    await user.click(within(dinner).getByRole("button", { name: "Search recipes" }));

    await user.type(await screen.findByLabelText("Search your recipes", undefined, T), "taco");
    await user.click(await screen.findByRole("button", { name: /Chicken Tacos/ }, T));
    await user.click(screen.getByRole("button", { name: /^Add to / }));

    await waitFor(() =>
      expect(addPlannedMeal).toHaveBeenCalledWith({
        plannedFor: THIS_WEEK,
        mealType: "dinner",
        recipeId: "r1",
        servingsOverride: null,
      })
    );
    expect(await screen.findByText(/^Added Chicken Tacos to /, undefined, T)).toBeInTheDocument();
    const updatedDinner = screen.getAllByRole("region", { name: /^Dinner on / })[0]!;
    expect(within(updatedDinner).getByText("Chicken Tacos")).toBeInTheDocument();
  });
});

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import RecipePickerCard from "../../../../features/recipes/components/RecipePickerCard";
import type { PlannerRecipeSearchCardProps } from "../../../../features/meal-plans/types";
import type { RecipeSummary } from "../../../../features/recipes/types";
import { renderWithProviders } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/recipes/api", () => ({
  listRecipes: vi.fn(),
}));

import { listRecipes } from "../../../../features/recipes/api";

const T = { timeout: 1500 };

const recipe = (id: string, title: string): RecipeSummary => ({
  id,
  title,
  description: null,
  prepMinutes: 10,
  cookMinutes: 20,
  tags: [],
  hasSource: false,
  rating: 4,
  createdAt: "2026-01-01T00:00:00Z",
});

function RecipeStandIn() {
  const location = useLocation();
  return <p>Recipe page, state: {JSON.stringify(location.state)}</p>;
}

function renderCard(overrides: Partial<PlannerRecipeSearchCardProps> = {}) {
  const props: PlannerRecipeSearchCardProps = {
    search: { slot: { date: "2026-12-08", mealType: "dinner" }, term: "", page: 1 },
    slotLabel: "Tue, Dec 8 · Dinner",
    onSearchChange: vi.fn(),
    onAdd: vi.fn(),
    adding: false,
    addError: null,
    addedRecipeId: null,
    onClose: vi.fn(),
    ...overrides,
  };
  renderWithProviders(
    <MemoryRouter initialEntries={["/meal-plans"]}>
      <Routes>
        <Route path="/meal-plans" element={<RecipePickerCard {...props} />} />
        <Route path="/recipes/:recipeId" element={<RecipeStandIn />} />
      </Routes>
    </MemoryRouter>
  );
  return props;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listRecipes).mockResolvedValue({
    recipes: [recipe("r1", "Chicken Tacos"), recipe("r2", "Veggie Soup")],
    totalCount: 12,
  });
});

describe("RecipePickerCard", () => {
  it("shows the slot and a short page of small results", async () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Find a recipe" })).toBeInTheDocument();
    expect(screen.getByText("Tue, Dec 8 · Dinner")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Chicken Tacos/ }, T)).toHaveTextContent("30 min");
    // Fewer per page than the Recipes page (12).
    expect(vi.mocked(listRecipes).mock.calls[0]?.[2]).toEqual({ page: 1, pageSize: 5 });
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("walks choosing a recipe: select it, then add it to the slot", async () => {
    const user = userEvent.setup();
    const { onAdd } = renderCard();

    const tacos = await screen.findByRole("button", { name: /Chicken Tacos/ }, T);
    expect(screen.queryByRole("link", { name: "Open recipe" })).not.toBeInTheDocument();
    await user.click(tacos);
    expect(tacos).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Add to Tue, Dec 8 · Dinner" }));
    expect(onAdd).toHaveBeenCalledWith("r1");
  });

  it("opens a recipe carrying the search, so going back reopens the card as it was", async () => {
    const user = userEvent.setup();
    const search = { slot: { date: "2026-12-08", mealType: "dinner" as const }, term: "taco", page: 2 };
    renderCard({ search });

    await user.click(await screen.findByRole("button", { name: /Chicken Tacos/ }, T));
    await user.click(screen.getByRole("link", { name: "Open recipe" }));

    expect(
      await screen.findByText(`Recipe page, state: ${JSON.stringify({ from: "meal-planner", recipeSearch: search })}`)
    ).toBeInTheDocument();
  });

  it("searches from page 1 as the user types, and pages through results", async () => {
    const user = userEvent.setup();
    const { onSearchChange } = renderCard();

    await user.type(screen.getByLabelText("Search your recipes"), "s");
    expect(onSearchChange).toHaveBeenCalledWith("s", 1);

    await user.click(await screen.findByRole("button", { name: "Next" }, T));
    expect(onSearchChange).toHaveBeenCalledWith("", 2);
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
  });

  it("confirms an added recipe, shows a failed add, and closes", async () => {
    const user = userEvent.setup();
    const { onClose } = renderCard({ addedRecipeId: "r2", addError: "Couldn't add the recipe." });

    expect(await screen.findByText("Added Veggie Soup to Tue, Dec 8 · Dinner.", undefined, T)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't add the recipe.");
    await user.click(screen.getByRole("button", { name: "Close recipe search" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("says when nothing matches", async () => {
    vi.mocked(listRecipes).mockResolvedValue({ recipes: [], totalCount: 0 });
    renderCard({ search: { slot: { date: "2026-12-08", mealType: "dinner" }, term: "zzz", page: 1 } });
    expect(await screen.findByText("No recipes match. Try another search.", undefined, T)).toBeInTheDocument();
  });
});

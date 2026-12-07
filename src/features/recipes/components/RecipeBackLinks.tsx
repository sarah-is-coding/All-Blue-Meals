import { Link } from "react-router-dom";
import type { PlannerRecipeSearch } from "../../meal-plans/types";

export type RecipeBackLinksState = {
  from?: "meal-planner" | "home";
  /** Opened from the planner's recipe search card: going back reopens it
   *  with the same slot, search, and page. */
  recipeSearch?: PlannerRecipeSearch;
};

type BackLink = { label: string; to: string; state?: object };

const RECIPES: BackLink = { label: "Recipes", to: "/recipes" };
const MEAL_PLANNER: BackLink = { label: "Meal Planner", to: "/meal-plans" };
const HOME: BackLink = { label: "Home", to: "/" };

/**
 * Where a recipe was opened from. From the planner's recipe search card,
 * back reopens the card as it was; a meal opened from the planner or the
 * home page goes back there; anything else came from the recipes list.
 */
function backLinksFor(state: RecipeBackLinksState | null): BackLink[] {
  if (state?.from === "meal-planner" && state.recipeSearch) {
    return [{ ...MEAL_PLANNER, state: { recipeSearch: state.recipeSearch } }];
  }
  if (state?.from === "meal-planner") return [MEAL_PLANNER];
  if (state?.from === "home") return [HOME];
  return [RECIPES];
}

export default function RecipeBackLinks({ state }: { state: RecipeBackLinksState | null }) {
  return (
    <>
      {backLinksFor(state).map((link) => (
        <Link key={link.to} className="btn btn--ghost" to={link.to} state={link.state}>
          Back to {link.label}
        </Link>
      ))}
    </>
  );
}

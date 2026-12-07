export type MealType = "breakfast" | "lunch" | "dinner";

export type MealPlannerDay = {
  dateIso: string;
  weekdayShort: string;
  monthDayLabel: string;
  fullLabel: string;
};

export type PlannedMeal = {
  id: string;
  recipeId: string | null;
  recipeTitle: string;
  plannedFor: string;
  mealType: MealType;
  servingsOverride: number | null;
  recipeServings: number | null;
  effectiveServings: number | null;
};

export type AddPlannedMealInput = {
  plannedFor: string;
  mealType: MealType;
  recipeId: string;
  servingsOverride: number | null;
};

export type MovePlannedMealInput = {
  itemId: string;
  plannedFor: string;
  mealType: MealType;
};

export type UpdatePlannedMealServingsInput = {
  itemId: string;
  servingsOverride: number | null;
};

export type MealPlanDayPreview = {
  dateIso: string;
  recipes: string[];
};

export type SavedMealPlan = {
  id: string;
  savedName: string;
  /** The dates the plan was saved from (end is always set; day offsets count from start). */
  startDate: string;
  endDate: string;
};

/** How copied or applied meals meet the meals already in the target dates. */
export type CopyMode = "add" | "replace";

/** A meal slot on the planner: a day and a meal. */
export type MealSlot = { date: string; mealType: MealType };

/**
 * The planner's recipe search card: which slot it's finding a recipe for,
 * and its search and page. Kept in the route state when a recipe is opened
 * from it, so "Back to Meal Planner" reopens the card as it was.
 */
export type PlannerRecipeSearch = { slot: MealSlot; term: string; page: number };

/** What the planner gives its recipe search card (the card itself is the
 *  recipes feature's; src/app connects the two). */
export type PlannerRecipeSearchCardProps = {
  search: PlannerRecipeSearch;
  /** "Tue, Dec 8 · Dinner" */
  slotLabel: string;
  onSearchChange: (term: string, page: number) => void;
  /** Adds the recipe to the slot. */
  onAdd: (recipeId: string) => void;
  adding: boolean;
  addError: string | null;
  /** The recipe just added, for the confirmation. */
  addedRecipeId: string | null;
  onClose: () => void;
};

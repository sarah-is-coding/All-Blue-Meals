import { createDateFromIso } from "../../../lib/utils/dates";
import { MEAL_TYPE_OPTIONS } from "../constants";
import type { MealSlot, MealType, PlannerRecipeSearch } from "../types";

const slotDateFormatter = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });

/** "Tue, Dec 8 · Dinner" */
export function formatMealSlot(slot: MealSlot): string {
  const meal = MEAL_TYPE_OPTIONS.find((option) => option.value === slot.mealType)?.label ?? slot.mealType;
  return `${slotDateFormatter.format(createDateFromIso(slot.date))} · ${meal}`;
}

const MEAL_TYPES: readonly string[] = MEAL_TYPE_OPTIONS.map((option) => option.value);
const isMealType = (value: unknown): value is MealType => typeof value === "string" && MEAL_TYPES.includes(value);

/** The recipe search card to reopen, from route state ("Back to Meal
 *  Planner" from a recipe opened in it), or null. */
export function readPlannerRecipeSearch(state: unknown): PlannerRecipeSearch | null {
  if (typeof state !== "object" || state === null || !("recipeSearch" in state)) return null;
  const search = state.recipeSearch;
  if (typeof search !== "object" || search === null) return null;
  const slot = "slot" in search ? search.slot : null;
  const term = "term" in search ? search.term : null;
  const page = "page" in search ? search.page : null;
  if (typeof slot !== "object" || slot === null) return null;
  const date = "date" in slot ? slot.date : null;
  const mealType = "mealType" in slot ? slot.mealType : null;
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !isMealType(mealType)) return null;
  return {
    slot: { date, mealType },
    term: typeof term === "string" ? term : "",
    page: typeof page === "number" && Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

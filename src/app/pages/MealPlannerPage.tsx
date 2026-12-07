import MealPlansPage from "../../features/meal-plans/pages/MealPlansPage";
import RecipePickerCard from "../../features/recipes/components/RecipePickerCard";

/**
 * The /meal-plans route: the planner with its recipe search card. The card
 * is the recipes feature's, and meal-plans can't import recipes (features
 * import one way: recipes -> meal-plans), so the app shell joins them.
 */
export default function MealPlannerPage() {
  return <MealPlansPage renderRecipeSearch={(props) => <RecipePickerCard {...props} />} />;
}

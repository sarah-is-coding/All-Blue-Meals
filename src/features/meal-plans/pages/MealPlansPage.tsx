import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import LoadingModal from "../../../components/feedback/LoadingModal";
import { useWeek } from "../../../lib/preferences/useWeek";
import MealPlannerCalendar from "../components/MealPlannerCalendar";
import PlanBrowserPanel from "../components/PlanBrowserPanel";
import { formatWeekRangeLabel, shiftWeekStartIso } from "../../../lib/utils/dates";
import { getWeekDays } from "../utils/weekDays";
import { useAddPlannedMeal, useMealPlanActions, useMealPlanWeek } from "../queries";
import type { MealType, PlannerRecipeSearch, PlannerRecipeSearchCardProps } from "../types";
import { formatMealSlot, readPlannerRecipeSearch } from "../utils/plannerRecipeSearch";
import {
  getPlannerStartWeek,
  saveMealPlannerViewState,
} from "../utils/mealPlannerViewState";
import { opensSavedPlansTab } from "../utils/savedPlansNavigation";

const isIsoDate = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);

type Props = {
  /** Renders the recipe search card (the recipes feature's; src/app passes
   *  it in, since meal-plans can't import recipes). */
  renderRecipeSearch?: (props: PlannerRecipeSearchCardProps) => ReactNode;
};

export default function MealPlansPage({ renderRecipeSearch }: Props) {
  const location = useLocation();
  const jumpToDate = (location.state as { jumpToDate?: string } | null)?.jumpToDate;
  const weeks = useWeek();

  // Back from a recipe opened in the search card: reopen it as it was.
  const [restoredSearch] = useState(() => readPlannerRecipeSearch(location.state));
  const [initialState] = useState(() => {
    const date = restoredSearch?.slot.date ?? jumpToDate;
    if (date && isIsoDate(date)) {
      return { weekStartIso: weeks.startOf(date) };
    }
    return { weekStartIso: getPlannerStartWeek(weeks.weekStartsOn) };
  });
  const [weekStartIso, setWeekStartIso] = useState(initialState.weekStartIso);
  const [centerDayIso, setCenterDayIso] = useState<string | null>(null);
  const week = useMealPlanWeek(weekStartIso);
  const { items } = week;
  const actions = useMealPlanActions();
  // Errors from add/move/remove/etc. The week's load error comes from `week.error`.
  const [actionError, setActionError] = useState<string | null>(null);
  const plannerError = actionError ?? week.error;
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [updatingServingsItemId, setUpdatingServingsItemId] = useState<string | null>(null);

  // ── Recipe search card ────────────────────────────────────────────────────
  // A slot's "Search recipes" opens it above Browse plans and scrolls to it.
  const [recipeSearch, setRecipeSearch] = useState<PlannerRecipeSearch | null>(restoredSearch);
  const [scrollRequest, setScrollRequest] = useState(restoredSearch ? 1 : 0);
  const recipeSearchRef = useRef<HTMLDivElement>(null);
  const addMeal = useAddPlannedMeal();
  // Scrolling is a browser API: do it once the card is on screen.
  useEffect(() => {
    if (scrollRequest > 0) recipeSearchRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [scrollRequest]);

  const openRecipeSearch = (date: string, mealType: MealType) => {
    setRecipeSearch((current) => ({
      slot: { date, mealType },
      term: current?.term ?? "",
      page: current?.page ?? 1,
    }));
    addMeal.reset();
    setScrollRequest((count) => count + 1);
  };

  const weekDays = useMemo(() => getWeekDays(weekStartIso), [weekStartIso]);
  const weekLabel = useMemo(() => formatWeekRangeLabel(weekStartIso), [weekStartIso]);

  const changeWeek = useCallback((nextWeekStartIso: string, dayToCenter: string | null = null) => {
    setWeekStartIso(nextWeekStartIso);
    setCenterDayIso(dayToCenter);
    setActionError(null);
  }, []);

  const handleViewWeek = (dateIso: string) => {
    changeWeek(weeks.startOf(dateIso), dateIso);
  };

  useEffect(() => {
    saveMealPlannerViewState({ weekStartIso });
  }, [weekStartIso]);

  const handleRemoveItem = useCallback(async (itemId: string) => {
    setRemovingItemId(itemId);
    setActionError(null);

    try {
      await actions.removeItem(itemId);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Failed to remove item.");
    } finally {
      setRemovingItemId((currentId) => (currentId === itemId ? null : currentId));
    }
  }, [actions]);

  const handleMoveItem = useCallback(
    async (itemId: string, plannedFor: string, mealType: MealType) => {
      const existingItem = items.find((item) => item.id === itemId);
      if (!existingItem) {
        return;
      }
      if (existingItem.plannedFor === plannedFor && existingItem.mealType === mealType) {
        return;
      }

      setMovingItemId(itemId);
      setActionError(null);

      try {
        await actions.moveItem({ itemId, plannedFor, mealType });
      } catch (error) {
        setActionError(error instanceof Error ? error.message : "Failed to move recipe.");
      } finally {
        setMovingItemId((currentId) => (currentId === itemId ? null : currentId));
      }
    },
    [items, actions]
  );

  /** Copy the meals planned between two dates into the viewed week. */
  const handleCopyRange = useCallback(
    async (startIso: string, endIso: string, mode: "add" | "replace") => {
      setActionError(null);
      await actions.copyRange(startIso, endIso, weekStartIso, mode);
    },
    [weekStartIso, actions]
  );

  /** Apply a saved plan starting at the viewed week. */
  const handleApplySavedPlan = useCallback(
    async (savedPlanId: string, mode: "add" | "replace") => {
      setActionError(null);
      await actions.applyPlan(savedPlanId, weekStartIso, mode);
    },
    [weekStartIso, actions]
  );

  const handleUpdateItemServings = useCallback(
    async (itemId: string, servingsOverride: number | null) => {
      const existingItem = items.find((item) => item.id === itemId);
      if (!existingItem || existingItem.servingsOverride === servingsOverride) {
        return;
      }

      setUpdatingServingsItemId(itemId);
      setActionError(null);

      try {
        await actions.updateServings({ itemId, servingsOverride });
      } catch (error) {
        setActionError(error instanceof Error ? error.message : "Failed to update servings.");
      } finally {
        setUpdatingServingsItemId((currentId) => (currentId === itemId ? null : currentId));
      }
    },
    [items, actions]
  );

  return (
    <section className="workspace-route meal-planner-route">
      <LoadingModal
        open={week.loading}
        title="Loading meal planner..."
        message="Preparing your calendar and saved meals."
      />
      {plannerError && (
        <p className="meal-planner-route__error error">{plannerError}</p>
      )}

      <div className="meal-planner-layout">
        <MealPlannerCalendar
          centerDayIso={week.loading ? null : centerDayIso}
          weekLabel={weekLabel}
          weekDays={weekDays}
          items={items}
          removingItemId={removingItemId}
          movingItemId={movingItemId}
          updatingServingsItemId={updatingServingsItemId}
          onShiftWeek={(weekOffset) => changeWeek(shiftWeekStartIso(weekStartIso, weekOffset))}
          onJumpToCurrentWeek={() => changeWeek(weeks.current())}
          onMoveItem={handleMoveItem}
          onUpdateItemServings={handleUpdateItemServings}
          onRemoveItem={handleRemoveItem}
          onSearchRecipes={renderRecipeSearch ? openRecipeSearch : undefined}
        />

        <div className="meal-planner-sidebar">
          {recipeSearch && renderRecipeSearch ? (
            <div ref={recipeSearchRef} className="meal-planner-sidebar__recipe-search">
              {renderRecipeSearch({
                search: recipeSearch,
                slotLabel: formatMealSlot(recipeSearch.slot),
                onSearchChange: (term, page) => setRecipeSearch({ ...recipeSearch, term, page }),
                onAdd: (recipeId) =>
                  addMeal.mutate({
                    plannedFor: recipeSearch.slot.date,
                    mealType: recipeSearch.slot.mealType,
                    recipeId,
                    servingsOverride: null,
                  }),
                adding: addMeal.isPending,
                addError: addMeal.error ? addMeal.error.message || "Couldn't add the recipe." : null,
                addedRecipeId: addMeal.isSuccess ? addMeal.variables.recipeId : null,
                onClose: () => setRecipeSearch(null),
              })}
            </div>
          ) : null}
          <PlanBrowserPanel
            currentWeekStartIso={weekStartIso}
            currentWeekHasItems={items.length > 0}
            onJumpToWeek={handleViewWeek}
            onCopyRange={handleCopyRange}
            onApplySavedPlan={handleApplySavedPlan}
            initialTab={opensSavedPlansTab(location.state) ? "saved" : "calendar"}
          />
        </div>
      </div>
    </section>
  );
}

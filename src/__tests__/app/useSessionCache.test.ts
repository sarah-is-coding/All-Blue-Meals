import { renderHook, waitFor } from "@testing-library/react";
import { useSessionCache } from "../../app/useSessionCache";
import { mealPlanKeys } from "../../features/meal-plans/queries";
import { recipeKeys } from "../../features/recipes/queries";
import { createDateFromIso, getWeekStartIso, shiftWeekStartIso } from "../../lib/utils/dates";
import { saveMealPlannerViewState } from "../../features/meal-plans/utils/mealPlannerViewState";
import { loadGroceryList, saveGroceryList } from "../../features/grocery/utils/groceryViewState";
import { createTestQueryClient } from "../utils/renderWithProviders";

vi.mock("../../features/meal-plans/api", () => ({
  listPlannedMealsForWeek: vi.fn().mockResolvedValue([]),
}));

// Preferences load before the planner's week (they say which day weeks start on).
vi.mock("../../features/preferences/api", () => ({
  getUserPreferences: vi.fn(),
}));

import { listPlannedMealsForWeek } from "../../features/meal-plans/api";
import { getUserPreferences } from "../../features/preferences/api";
import { DEFAULT_PREFERENCES } from "../../lib/preferences/types";

const THIS_WEEK = getWeekStartIso(new Date(), 0);

const requestedWeeks = () =>
  vi.mocked(listPlannedMealsForWeek).mock.calls.map(([week]) => week);

describe("useSessionCache", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    vi.mocked(getUserPreferences).mockResolvedValue(DEFAULT_PREFERENCES);
  });

  it("loads the user's preferences, then prefetches weeks starting on their day", async () => {
    vi.mocked(getUserPreferences).mockResolvedValue({ ...DEFAULT_PREFERENCES, weekStartsOn: 1 });
    const client = createTestQueryClient();
    renderHook(() => useSessionCache("user-1", client));

    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
    expect(getUserPreferences).toHaveBeenCalledWith("user-1");
    const thisMondayWeek = getWeekStartIso(new Date(), 1);
    expect(requestedWeeks()[0]).toBe(thisMondayWeek);
    expect(createDateFromIso(thisMondayWeek).getDay()).toBe(1);
  });

  it("still prefetches the planner's week (Sunday weeks) when preferences can't load", async () => {
    vi.mocked(getUserPreferences).mockRejectedValue(new Error("offline"));
    const client = createTestQueryClient();
    renderHook(() => useSessionCache("user-1", client));

    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
    expect(requestedWeeks()[0]).toBe(THIS_WEEK);
  });

  it("prefetches last, this, and next week's meal plan when a user signs in", async () => {
    const client = createTestQueryClient();
    const { rerender } = renderHook(({ userId }) => useSessionCache(userId, client), {
      initialProps: { userId: null as string | null },
    });
    expect(listPlannedMealsForWeek).not.toHaveBeenCalled();

    rerender({ userId: "user-1" });

    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
    for (const week of [shiftWeekStartIso(THIS_WEEK, -1), THIS_WEEK, shiftWeekStartIso(THIS_WEEK, 1)]) {
      expect(listPlannedMealsForWeek).toHaveBeenCalledWith(week);
      await waitFor(() =>
        expect(client.getQueryData(mealPlanKeys.week("user-1", week))).toEqual([])
      );
    }
  });

  it("loads the planner's week first, then the weeks either side", async () => {
    const client = createTestQueryClient();
    renderHook(() => useSessionCache("user-1", client));

    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
    expect(requestedWeeks()).toEqual([
      THIS_WEEK,
      shiftWeekStartIso(THIS_WEEK, -1),
      shiftWeekStartIso(THIS_WEEK, 1),
    ]);
  });

  it("prefetches around the week last viewed in this tab (e.g. after a reload)", async () => {
    saveMealPlannerViewState({ weekStartIso: "2026-01-04" });
    const client = createTestQueryClient();
    renderHook(() => useSessionCache("user-1", client));

    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
    expect(requestedWeeks()).toEqual(["2026-01-04", "2025-12-28", "2026-01-11"]);
  });

  it("prefetches when the app opens with a saved session", async () => {
    const client = createTestQueryClient();
    renderHook(() => useSessionCache("user-1", client));
    await waitFor(() => expect(listPlannedMealsForWeek).toHaveBeenCalledTimes(3));
  });

  it("clears the whole cache when the user signs out", async () => {
    const client = createTestQueryClient();
    const { rerender } = renderHook(({ userId }) => useSessionCache(userId, client), {
      initialProps: { userId: "user-1" as string | null },
    });
    await waitFor(() =>
      expect(client.getQueryData(mealPlanKeys.week("user-1", THIS_WEEK))).toEqual([])
    );

    saveMealPlannerViewState({ weekStartIso: "2026-01-04" });
    rerender({ userId: null });

    expect(client.getQueryCache().getAll()).toHaveLength(0);
    // The planner's remembered week is cleared too, so the next person to sign
    // in on this tab starts on the current week.
    expect(window.sessionStorage.getItem("planmymeals:meal-plans:view-state")).toBeNull();
  });

  it("forgets the grocery list kept on this device when the user signs out", () => {
    const client = createTestQueryClient();
    const { rerender } = renderHook(({ userId }) => useSessionCache(userId, client), {
      initialProps: { userId: "user-1" as string | null },
    });
    saveGroceryList("user-1", {
      source: { kind: "range", startIso: "2026-11-22", endIso: "2026-11-28" },
      items: [],
      builtAt: 1,
      checked: [],
    });

    rerender({ userId: null });

    expect(loadGroceryList("user-1")).toBeNull();
  });

  it("clears the previous user's data when a different user signs in", async () => {
    const client = createTestQueryClient();
    const { rerender } = renderHook(({ userId }) => useSessionCache(userId, client), {
      initialProps: { userId: "user-1" },
    });
    await waitFor(() =>
      expect(client.getQueryData(mealPlanKeys.week("user-1", THIS_WEEK))).toEqual([])
    );

    rerender({ userId: "user-2" });

    expect(client.getQueryData(mealPlanKeys.week("user-1", THIS_WEEK))).toBeUndefined();
    await waitFor(() =>
      expect(client.getQueryData(mealPlanKeys.week("user-2", THIS_WEEK))).toEqual([])
    );
  });

  it("sign-out wipes cached saved plans and recipes", async () => {
    const client = createTestQueryClient();
    const { rerender } = renderHook(({ userId }) => useSessionCache(userId, client), {
      initialProps: { userId: "user-1" as string | null },
    });
    client.setQueryData(mealPlanKeys.savedList("user-1"), [{ id: "plan-1" }]);
    client.setQueryData(recipeKeys.detail("user-1", "r1"), { id: "r1" });
    client.setQueryData(
      recipeKeys.list("user-1", { searchTerm: "", filters: {} as never, page: 1, pageSize: 12 }),
      { recipes: [], totalCount: 0 }
    );

    rerender({ userId: null });

    expect(client.getQueryCache().getAll()).toHaveLength(0);
  });
});

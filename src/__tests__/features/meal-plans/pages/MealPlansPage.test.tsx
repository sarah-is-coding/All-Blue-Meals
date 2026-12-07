import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  createTestQueryClient,
  renderWithProviders,
  TEST_USER_ID,
} from "../../../utils/renderWithProviders";
import { prefetchMealPlanWeeks } from "../../../../features/meal-plans/queries";
import { MemoryRouter } from "react-router-dom";
import MealPlansPage from "../../../../features/meal-plans/pages/MealPlansPage";
import type { UserPreferences } from "../../../../lib/preferences/types";
import type { PlannedMeal, PlannerRecipeSearchCardProps } from "../../../../features/meal-plans/types";
import {
  createDateFromIso,
  getWeekEndIso,
  getWeekStartIso,
  shiftWeekStartIso,
} from "../../../../lib/utils/dates";

vi.mock("../../../../features/meal-plans/api", () => ({
  listPlannedMealsBetween: vi.fn().mockResolvedValue([]),
  listPlannedMealsForWeek: vi.fn().mockResolvedValue([]),
  applySavedPlan: vi.fn(),
  copyMealsBetween: vi.fn(),
  deletePlannedMeal: vi.fn(),
  movePlannedMeal: vi.fn(),
  updatePlannedMealServings: vi.fn(),
  addPlannedMeal: vi.fn(),
  previewSavedMealPlan: vi.fn(),
  saveMealsAsPlan: vi.fn(),
  searchSavedMealPlans: vi.fn().mockResolvedValue([]),
}));

import {
  addPlannedMeal,
  copyMealsBetween,
  deletePlannedMeal,
  listPlannedMealsBetween,
  listPlannedMealsForWeek,
} from "../../../../features/meal-plans/api";

const mockListPlannedMealsForWeek = vi.mocked(listPlannedMealsForWeek);

const THIS_WEEK = getWeekStartIso(new Date(), 0);
const NEXT_WEEK = shiftWeekStartIso(THIS_WEEK, 1);

const item = (id: string, recipeTitle: string, plannedFor: string): PlannedMeal => ({
  id,
  recipeId: `recipe-${id}`,
  recipeTitle,
  plannedFor,
  mealType: "dinner",
  servingsOverride: null,
  recipeServings: 4,
  effectiveServings: 4,
});

const ITEMS_BY_WEEK: Record<string, PlannedMeal[]> = {
  [THIS_WEEK]: [item("a", "Tacos", THIS_WEEK)],
  [NEXT_WEEK]: [item("b", "Lasagna", NEXT_WEEK)],
};

const T = { timeout: 1500 };

const renderPage = (
  initialEntries: Parameters<typeof MemoryRouter>[0]["initialEntries"],
  client = createTestQueryClient(),
  preferences: Partial<UserPreferences> = {}
) =>
  renderWithProviders(
    <MemoryRouter initialEntries={initialEntries}>
      <MealPlansPage />
    </MemoryRouter>,
    { client, preferences }
  );

const renderWithPreferences = (jumpToDate: string, preferences: Partial<UserPreferences>) =>
  renderPage([{ pathname: "/meal-plans", state: { jumpToDate } }], createTestQueryClient(), preferences);

describe("MealPlansPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockListPlannedMealsForWeek.mockResolvedValue([]);
    vi.mocked(listPlannedMealsBetween).mockResolvedValue([]);
  });

  it("jumps to the incoming week and preselects it in Browse plans", async () => {
    const jumpToDate = "2026-03-18";
    const expectedWeekStartIso = getWeekStartIso(createDateFromIso(jumpToDate), 0);
    const expectedWeekEndIso = getWeekEndIso(expectedWeekStartIso);

    renderPage([{ pathname: "/meal-plans", state: { jumpToDate } }]);

    expect(screen.getByLabelText("From")).toHaveValue(expectedWeekStartIso);
    expect(screen.getByLabelText("To")).toHaveValue(expectedWeekEndIso);
    expect(screen.getByRole("grid", { name: "March 2026" })).toBeInTheDocument();
    for (const day of [expectedWeekStartIso, expectedWeekEndIso]) {
      expect(screen.getByRole("gridcell", { name: day })).toHaveAttribute("aria-selected", "true");
    }
    await waitFor(() => {
      expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith(expectedWeekStartIso);
    });
  });

  it("keeps the initial Browse plans selection when the destination week changes", async () => {
    renderPage(["/meal-plans"]);

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));

    await waitFor(() => expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith(NEXT_WEEK));
    expect(screen.getByLabelText("From")).toHaveValue(THIS_WEEK);
    expect(screen.getByLabelText("To")).toHaveValue(getWeekEndIso(THIS_WEEK));
  });

  it("shifts the Browse plans week into the next month without moving the planner week", () => {
    renderPage([{ pathname: "/meal-plans", state: { jumpToDate: "2026-03-18" } }]);
    const forward = screen.getByRole("button", { name: "Move dates forward a week" });

    for (let week = 0; week < 3; week += 1) fireEvent.click(forward);

    expect(screen.getByLabelText("From")).toHaveValue("2026-04-05");
    expect(screen.getByLabelText("To")).toHaveValue("2026-04-11");
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: "2026-04-05" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: "Apply from Mar 15" })).toBeInTheDocument();
  });

  it("opens the selected week and focuses the day card for the first selected date", async () => {
    renderPage([{ pathname: "/meal-plans", state: { jumpToDate: "2026-03-18" } }]);
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-11" } });

    fireEvent.click(screen.getByRole("button", { name: "View week" }));

    expect(screen.getByText("Mar 8, 2026 - Mar 14, 2026")).toBeInTheDocument();
    const day = await screen.findByRole("region", { name: "Wednesday, March 11" });
    expect(day).toHaveFocus();
    for (const meal of ["Breakfast", "Lunch", "Dinner"]) {
      expect(within(day).getByText(meal)).toBeInTheDocument();
    }
    expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith("2026-03-08");
  });

  // The Calendar tab's dates start on the viewed week and run one planning
  // period, so they begin on the week being planned whatever the cadence. A
  // monthly cadence once preselected the calendar month (Mar 1–31 while viewing
  // Mar 15), which showed "View week" and offered to copy the month onto itself.
  describe("with the user's preferences", () => {
    it("preselects a month from the viewed week, with no View week or Apply to the same dates", () => {
      renderWithPreferences("2026-03-18", { planningCadence: { unit: "month", count: 1 } });

      expect(screen.getByLabelText("From")).toHaveValue("2026-03-15");
      expect(screen.getByLabelText("To")).toHaveValue("2026-04-14");
      expect(screen.queryByRole("button", { name: "View week" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Apply from Mar 15" })).toBeDisabled();
    });

    it("preselects 2 weeks from the viewed week", () => {
      renderWithPreferences("2026-03-18", { planningCadence: { unit: "week", count: 2 } });
      expect(screen.getByLabelText("From")).toHaveValue("2026-03-15");
      expect(screen.getByLabelText("To")).toHaveValue("2026-03-28");
      expect(screen.queryByRole("button", { name: "View week" })).not.toBeInTheDocument();
    });

    it("keeps the same dates when the Calendar tab is reopened after View week", async () => {
      renderWithPreferences("2026-03-18", { planningCadence: { unit: "month", count: 1 } });
      // Thu Feb 26's week (Feb 22–28) starts in February, unlike the viewed March week.
      fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-02-26" } });
      fireEvent.click(screen.getByRole("button", { name: "View week" }));
      expect(screen.getByText("Feb 22, 2026 - Feb 28, 2026")).toBeInTheDocument();

      // Reopening the tab starts on the newly viewed week, and stays there
      // (not on February 1, which would offer View week again, further back).
      fireEvent.click(screen.getByRole("tab", { name: "Saved plans" }));
      fireEvent.click(screen.getByRole("tab", { name: "Calendar" }));
      expect(screen.getByLabelText("From")).toHaveValue("2026-02-22");
      expect(screen.getByLabelText("To")).toHaveValue("2026-03-21");
      expect(screen.queryByRole("button", { name: "View week" })).not.toBeInTheDocument();
    });

    it("View week opens the Monday week holding the picked date when weeks start on Monday", async () => {
      renderWithPreferences("2026-03-18", { weekStartsOn: 1 });
      expect(screen.getByText("Mar 16, 2026 - Mar 22, 2026")).toBeInTheDocument();
      expect(screen.getByLabelText("From")).toHaveValue("2026-03-16");
      expect(screen.queryByRole("button", { name: "View week" })).not.toBeInTheDocument();

      // Sunday Mar 15 ends the week before when weeks start on Monday.
      fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-03-15" } });
      fireEvent.click(screen.getByRole("button", { name: "View week" }));

      expect(screen.getByText("Mar 9, 2026 - Mar 15, 2026")).toBeInTheDocument();
      expect(await screen.findByRole("region", { name: "Sunday, March 15" })).toHaveFocus();
      expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith("2026-03-09");
      // The row is just the seven days, Monday first: no empty column before
      // it where Sunday would be (the row used to be padded at both ends).
      const row = document.querySelector(".meal-calendar__grid")!;
      expect(row.className).toBe("meal-calendar__grid");
      const days = Array.from(row.children);
      expect(days).toHaveLength(7);
      expect(within(days[0] as HTMLElement).getByRole("heading", { level: 2 })).toHaveTextContent("Mon");
      // Now viewing that week: nothing more to jump to.
      expect(screen.queryByRole("button", { name: "View week" })).not.toBeInTheDocument();
    });
  });

  it("dismisses an open confirmation when the destination week changes", async () => {
    vi.mocked(listPlannedMealsBetween).mockImplementation(async (start) =>
      start === "2026-03-08" ? [item("source", "Pasta", start)] : []
    );
    renderPage([{ pathname: "/meal-plans", state: { jumpToDate: "2026-03-18" } }]);
    const back = screen.getByRole("button", { name: "Move dates back a week" });
    fireEvent.click(back);
    const apply = screen.getByRole("button", { name: "Apply from Mar 15" });
    await waitFor(() => expect(apply).toBeEnabled());
    fireEvent.click(apply);
    expect(screen.getByRole("button", { name: "Confirm apply" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.queryByRole("button", { name: "Confirm apply" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply from Mar 22" })).toBeInTheDocument();
    expect(copyMealsBetween).not.toHaveBeenCalled();
  });

  it("opens Browse plans on Calendar by default", () => {
    renderPage(["/meal-plans"]);
    expect(screen.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");
  });

  // Coming back from the Saved Meal Plans page.
  it("opens Browse plans on Saved plans when asked to", () => {
    renderPage([{ pathname: "/meal-plans", state: { planBrowserTab: "saved" } }]);
    expect(screen.getByRole("tab", { name: "Saved plans" })).toHaveAttribute("aria-selected", "true");
  });

  it("falls back to the current week when there is no jumpToDate", async () => {
    const expectedWeekStartIso = getWeekStartIso(new Date(), 0);

    renderPage(["/meal-plans"]);

    await waitFor(() => {
      expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith(expectedWeekStartIso);
    });
  });
});

// The planner used to keep weeks in a sessionStorage cache so revisits showed
// instantly. That cache was removed (it had to be rewritten after every
// change and cleared on sign-out); weeks now load on demand, and the shared
// LoadingModal only appears when a load is slow.
describe("MealPlansPage — loading weeks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockListPlannedMealsForWeek.mockImplementation(async (weekStartIso) => ITEMS_BY_WEEK[weekStartIso] ?? []);
  });

  // Behavior change: the planner used to show its modal immediately and keep
  // it up for at least 480 ms. LoadingModal now applies one shared timing
  // everywhere: it only appears if loading takes longer than ~280 ms.
  it("does not flash the loading modal when a load is fast", async () => {
    renderPage(["/meal-plans"]);
    expect(await screen.findByText("Tacos", undefined, T)).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the loading modal when a load is slow, then the week's meals", async () => {
    // The planner also prefetches neighbouring weeks, so hold each week's
    // request separately and release only the one being viewed.
    const pending = new Map<string, () => void>();
    mockListPlannedMealsForWeek.mockImplementation(
      (weekStartIso) =>
        new Promise((resolve) => {
          pending.set(weekStartIso, () => resolve(ITEMS_BY_WEEK[weekStartIso] ?? []));
        })
    );
    const finishLoading = () => pending.get(THIS_WEEK)?.();
    renderPage(["/meal-plans"]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

    expect(await screen.findByRole("alertdialog", undefined, T)).toHaveTextContent(
      /loading meal planner/i
    );

    await act(async () => finishLoading());
    expect(await screen.findByText("Tacos", undefined, T)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(), T);
  });

  it("shows prefetched weeks immediately, with no loading state", async () => {
    // What sign-in prefetching gives the user: the planner opens fully drawn.
    const client = createTestQueryClient();
    await prefetchMealPlanWeeks(client, TEST_USER_ID, [THIS_WEEK, NEXT_WEEK]);
    mockListPlannedMealsForWeek.mockClear();

    renderPage(["/meal-plans"], client);
    expect(screen.getByText("Tacos")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByText("Lasagna")).toBeInTheDocument();
    expect(mockListPlannedMealsForWeek).not.toHaveBeenCalledWith(THIS_WEEK);
  });

  it("loads the next week, showing its meals once they arrive", async () => {
    renderPage(["/meal-plans"]);
    await screen.findByText("Tacos", undefined, T);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(), T);

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.queryByText("Tacos")).not.toBeInTheDocument();

    expect(await screen.findByText("Lasagna", undefined, T)).toBeInTheDocument();
    expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith(NEXT_WEEK);
  });

  it("ignores a slow response for a week the user has already left", async () => {
    let releaseThisWeek!: () => void;
    mockListPlannedMealsForWeek.mockImplementation((weekStartIso) =>
      weekStartIso === THIS_WEEK
        ? new Promise((resolve) => {
            releaseThisWeek = () => resolve(ITEMS_BY_WEEK[THIS_WEEK]);
          })
        : Promise.resolve(ITEMS_BY_WEEK[weekStartIso] ?? [])
    );
    renderPage(["/meal-plans"]);

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(await screen.findByText("Lasagna", undefined, T)).toBeInTheDocument();

    await act(async () => releaseThisWeek());
    expect(screen.queryByText("Tacos")).not.toBeInTheDocument();
    expect(screen.getByText("Lasagna")).toBeInTheDocument();
  });

  it("removes an item from the calendar after deleting it", async () => {
    vi.mocked(deletePlannedMeal).mockResolvedValue(undefined);
    renderPage(["/meal-plans"]);
    await screen.findByText("Tacos", undefined, T);

    fireEvent.click(screen.getByRole("button", { name: "Remove Tacos" }));

    await waitFor(() => expect(screen.queryByText("Tacos")).not.toBeInTheDocument(), T);
    expect(deletePlannedMeal).toHaveBeenCalledWith("a");
  });

  it("shows an action error, and clears it when changing weeks", async () => {
    vi.mocked(deletePlannedMeal).mockRejectedValue(new Error("Could not delete"));
    renderPage(["/meal-plans"]);
    await screen.findByText("Tacos", undefined, T);

    fireEvent.click(screen.getByRole("button", { name: "Remove Tacos" }));
    expect(await screen.findByText("Could not delete", undefined, T)).toBeInTheDocument();
    expect(screen.getByText("Tacos")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.queryByText("Could not delete")).not.toBeInTheDocument();
  });

  it("shows the error when a week fails to load", async () => {
    mockListPlannedMealsForWeek.mockRejectedValue(new Error("Network down"));
    renderPage(["/meal-plans"]);
    expect(await screen.findByText("Network down", undefined, T)).toBeInTheDocument();
  });
});

describe("MealPlansPage — recipe search card", () => {
  // A stand-in for the recipes feature's card: shows what the page gives it.
  function CardStandIn(props: PlannerRecipeSearchCardProps) {
    return (
      <section aria-label="Recipe search">
        <p>For {props.slotLabel}</p>
        <p>
          term: {props.search.term}, page: {props.search.page}
        </p>
        {props.addedRecipeId ? <p>added: {props.addedRecipeId}</p> : null}
        <button type="button" onClick={() => props.onSearchChange("taco", 2)}>
          search taco
        </button>
        <button type="button" onClick={() => props.onAdd("recipe-9")}>
          add recipe-9
        </button>
        <button type="button" onClick={props.onClose}>
          close
        </button>
      </section>
    );
  }

  const renderWithCard = (initialEntries: Parameters<typeof MemoryRouter>[0]["initialEntries"]) =>
    renderWithProviders(
      <MemoryRouter initialEntries={initialEntries}>
        <MealPlansPage renderRecipeSearch={(props) => <CardStandIn {...props} />} />
      </MemoryRouter>
    );

  let scrolled: Element[] = [];
  const original = Element.prototype.scrollIntoView;
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockListPlannedMealsForWeek.mockResolvedValue([]);
    vi.mocked(listPlannedMealsBetween).mockResolvedValue([]);
    scrolled = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = original;
  });

  it("opens above Browse plans for the slot's Search recipes, and scrolls to it", async () => {
    renderWithCard(["/meal-plans"]);
    const slotName = new RegExp(`^Dinner on `);
    const dinner = (await screen.findAllByRole("region", { name: slotName }, T))[0]!;

    fireEvent.click(within(dinner).getByRole("button", { name: "Search recipes" }));

    const card = await screen.findByRole("region", { name: "Recipe search" }, T);
    expect(within(card).getByText(/^For .* · Dinner$/)).toBeInTheDocument();
    const browse = screen.getByRole("heading", { name: "Browse plans" });
    expect(card.compareDocumentPosition(browse) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(scrolled.some((element) => element.contains(card))).toBe(true));
  });

  it("adds the chosen recipe to the slot", async () => {
    vi.mocked(addPlannedMeal).mockResolvedValue(item("new", "Tacos", THIS_WEEK));
    renderWithCard(["/meal-plans"]);
    const dinner = (await screen.findAllByRole("region", { name: /^Dinner on / }, T))[0]!;
    fireEvent.click(within(dinner).getByRole("button", { name: "Search recipes" }));

    fireEvent.click(await screen.findByRole("button", { name: "add recipe-9" }, T));

    await waitFor(() =>
      expect(addPlannedMeal).toHaveBeenCalledWith({
        plannedFor: THIS_WEEK,
        mealType: "dinner",
        recipeId: "recipe-9",
        servingsOverride: null,
      })
    );
    expect(await screen.findByText("added: recipe-9", undefined, T)).toBeInTheDocument();
  });

  it("keeps its search and page, and closes", async () => {
    renderWithCard(["/meal-plans"]);
    const dinner = (await screen.findAllByRole("region", { name: /^Dinner on / }, T))[0]!;
    fireEvent.click(within(dinner).getByRole("button", { name: "Search recipes" }));

    fireEvent.click(await screen.findByRole("button", { name: "search taco" }, T));
    expect(screen.getByText("term: taco, page: 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(screen.queryByRole("region", { name: "Recipe search" })).not.toBeInTheDocument();
  });

  it("reopens as it was when coming back from a recipe opened in it, on that slot's week", async () => {
    const recipeSearch = { slot: { date: "2026-03-18", mealType: "lunch" }, term: "soup", page: 3 };
    renderWithCard([{ pathname: "/meal-plans", state: { recipeSearch } }]);

    const card = await screen.findByRole("region", { name: "Recipe search" }, T);
    expect(within(card).getByText("For Wed, Mar 18 · Lunch")).toBeInTheDocument();
    expect(within(card).getByText("term: soup, page: 3")).toBeInTheDocument();
    await waitFor(() =>
      expect(mockListPlannedMealsForWeek).toHaveBeenCalledWith(getWeekStartIso(createDateFromIso("2026-03-18"), 0))
    );
    await waitFor(() => expect(scrolled.some((element) => element.contains(card))).toBe(true));
  });
});

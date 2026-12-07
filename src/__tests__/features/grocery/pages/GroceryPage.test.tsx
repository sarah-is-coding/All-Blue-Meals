import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import GroceryPage from "../../../../features/grocery/pages/GroceryPage";
import type { GroceryItemDraft } from "../../../../features/grocery/types";
import type { SavedMealPlan } from "../../../../features/meal-plans/types";
import type { UserPreferences } from "../../../../lib/preferences/types";
import { getWeekEndIso, getWeekStartIso, shiftWeekStartIso, toIsoDate } from "../../../../lib/utils/dates";
import { renderWithProviders, TEST_USER_ID } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/grocery/api", () => ({
  buildGroceryItemsForRange: vi.fn(),
  buildGroceryItemsForSavedPlan: vi.fn(),
}));

vi.mock("../../../../features/kroger/api", () => ({
  matchKrogerProducts: vi.fn(),
  getKrogerProductOptions: vi.fn(),
  listKrogerPicks: vi.fn(),
  saveKrogerPick: vi.fn(),
  getKrogerConnection: vi.fn(),
  getKrogerSignInUrl: vi.fn(),
  addToKrogerCart: vi.fn(),
}));

vi.mock("../../../../lib/openExternalPage", () => ({ openExternalPage: vi.fn() }));

// The saved-plan list searches saved plans and previews the picked one.
vi.mock("../../../../features/meal-plans/api", () => ({
  searchSavedMealPlans: vi.fn(),
  listPlannedMealsBetween: vi.fn(),
  previewSavedMealPlan: vi.fn(),
}));

// Mock the calendar with fixed day buttons; its month grid has its own tests.
vi.mock("../../../../features/meal-plans/components/MealDatesCalendar", () => ({
  default: ({
    onSelectDay,
    rangeStartIso,
    rangeEndIso,
  }: {
    rangeStartIso: string | null;
    rangeEndIso: string | null;
    onSelectDay: (dateIso: string) => void;
  }) => (
    <div data-testid="meal-dates-calendar" data-range={`${rangeStartIso}..${rangeEndIso}`}>
      {["2026-05-18", "2026-05-20", "2026-05-24"].map((iso) => (
        <button key={iso} type="button" onClick={() => onSelectDay(iso)}>
          Day {iso}
        </button>
      ))}
    </div>
  ),
}));

import {
  buildGroceryItemsForSavedPlan,
  buildGroceryItemsForRange,
} from "../../../../features/grocery/api";
import {
  listPlannedMealsBetween,
  previewSavedMealPlan,
  searchSavedMealPlans,
} from "../../../../features/meal-plans/api";
import type { PlannedMeal } from "../../../../features/meal-plans/types";
import {
  addToKrogerCart,
  getKrogerConnection,
  getKrogerSignInUrl,
  listKrogerPicks,
  matchKrogerProducts,
  saveKrogerPick,
} from "../../../../features/kroger/api";
import { readPendingSignIn } from "../../../../features/kroger/utils/krogerSignIn";
import { openExternalPage } from "../../../../lib/openExternalPage";
import type { KrogerProduct } from "../../../../features/kroger/types";

const T = { timeout: 1500 };
const THIS_WEEK = getWeekStartIso(new Date(), 0);
const NEXT_WEEK = shiftWeekStartIso(THIS_WEEK, 1);

const RANGE_ITEMS: GroceryItemDraft[] = [
  { ingredientName: "tortillas", quantity: "8", unit: "", category: "bakery_bread", substitutes: [] },
  { ingredientName: "ground beef", quantity: "1", unit: "lb", category: "meat_seafood", substitutes: [] },
];

const SAVED_PLAN: SavedMealPlan = {
  id: "plan-saved",
  savedName: "Lean week",
  startDate: "2026-04-06",
  endDate: "2026-04-12",
};
const SAVED_PLAN_ITEMS: GroceryItemDraft[] = [
  { ingredientName: "lettuce", quantity: "1", unit: "head", category: "produce", substitutes: [] },
  { ingredientName: "chicken breast", quantity: "2", unit: "lb", category: "meat_seafood", substitutes: [] },
  { ingredientName: "olive oil", quantity: "", unit: "", category: null, substitutes: [] },
];

function renderPage(
  initialEntries?: Parameters<typeof MemoryRouter>[0]["initialEntries"],
  preferences?: Partial<UserPreferences>
) {
  renderWithProviders(
    <MemoryRouter initialEntries={initialEntries}>
      <GroceryPage />
    </MemoryRouter>,
    { preferences }
  );
}

const build = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Build Grocery List" }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(searchSavedMealPlans).mockResolvedValue([SAVED_PLAN]);
  vi.mocked(listPlannedMealsBetween).mockResolvedValue([]);
  vi.mocked(previewSavedMealPlan).mockResolvedValue([]);
  vi.mocked(buildGroceryItemsForRange).mockResolvedValue(RANGE_ITEMS);
  vi.mocked(buildGroceryItemsForSavedPlan).mockResolvedValue(SAVED_PLAN_ITEMS);
});

describe("GroceryPage — building from dates", () => {
  it("defaults to this week and builds a checklist from those dates", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByLabelText("From")).toHaveValue(THIS_WEEK);
    expect(screen.getByLabelText("To")).toHaveValue(getWeekEndIso(THIS_WEEK));

    await build(user);
    for (const item of RANGE_ITEMS) {
      expect(await screen.findByText(item.ingredientName, undefined, T)).toBeInTheDocument();
    }
    expect(buildGroceryItemsForRange).toHaveBeenCalledWith(THIS_WEEK, getWeekEndIso(THIS_WEEK));

    // Generated lists are used directly on this page.
    expect(screen.queryByRole("button", { name: /save list/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /manage saved lists/i })).not.toBeInTheDocument();
  });

  it("defaults to the user's planning period: this month", () => {
    renderPage(undefined, { planningCadence: { unit: "month", count: 1 } });
    const now = new Date();
    expect(screen.getByLabelText("From")).toHaveValue(toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1)));
    expect(screen.getByLabelText("To")).toHaveValue(toIsoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  });

  it("defaults to this week starting Monday when the user's weeks start on Monday", () => {
    renderPage(undefined, { weekStartsOn: 1 });
    const monday = getWeekStartIso(new Date(), 1);
    expect(screen.getByLabelText("From")).toHaveValue(monday);
    expect(screen.getByLabelText("To")).toHaveValue(getWeekEndIso(monday));
  });

  it("builds from any dates you pick, of any length", async () => {
    const user = userEvent.setup();
    renderPage();

    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-05-28" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-08" } });
    await build(user);
    await screen.findByText("tortillas", undefined, T);

    expect(buildGroceryItemsForRange).toHaveBeenCalledWith("2026-05-28", "2026-06-08");
    expect(screen.getByRole("heading", {
      name: "Grocery List · May 28, 2026 – Jun 8, 2026",
    })).toBeInTheDocument();
  });

  // The This week / Next week presets were removed with the always-open
  // calendar; the arrows still move the range a week at a time.
  it("the arrows move the range a week at a time", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Move dates forward a week" }));
    expect(screen.getByLabelText("From")).toHaveValue(NEXT_WEEK);
    expect(screen.getByLabelText("To")).toHaveValue(getWeekEndIso(NEXT_WEEK));

    await user.click(screen.getByRole("button", { name: "Move dates back a week" }));
    expect(screen.getByLabelText("From")).toHaveValue(THIS_WEEK);
  });

  it("moving the start past the end pulls the end along", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2099-01-10" } });
    expect(screen.getByLabelText("To")).toHaveValue("2099-01-10");
  });

  it("can't be given a backwards range: the end pulls the start along", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-06-10" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-01" } });
    expect(screen.getByLabelText("From")).toHaveValue("2026-06-01");
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeEnabled();
  });

  it("explains when the selected dates yield an empty checklist", async () => {
    vi.mocked(buildGroceryItemsForRange).mockResolvedValue([]);
    const user = userEvent.setup();
    renderPage();

    await build(user);

    expect(await screen.findByText(/No ingredients found/, undefined, T)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});

describe("GroceryPage — ticking items", () => {
  it("checks and unchecks just the selected item", async () => {
    const user = userEvent.setup();
    renderPage();
    await build(user);

    const beef = await screen.findByRole("checkbox", { name: /ground beef/ }, T);
    const tortillas = screen.getByRole("checkbox", { name: /tortillas/ });
    await user.click(beef);
    expect(beef).toBeChecked();
    expect(tortillas).not.toBeChecked();
    expect(screen.getByText("1/2 checked")).toBeInTheDocument();

    await user.click(beef);
    expect(beef).not.toBeChecked();
    expect(screen.getByText("0/2 checked")).toBeInTheDocument();
  });

  it("starts a rebuilt list fresh, with nothing ticked", async () => {
    const user = userEvent.setup();
    renderPage();
    await build(user);
    await user.click(await screen.findByRole("checkbox", { name: /ground beef/ }, T));
    expect(screen.getByText("1/2 checked")).toBeInTheDocument();

    await build(user);
    expect(await screen.findByText("0/2 checked", undefined, T)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /ground beef/ })).not.toBeChecked();
  });
});

describe("GroceryPage — leaving and coming back", () => {
  // Each render is a fresh cache, like reloading the page or reopening the
  // browser: the list comes from what was kept on this device.
  it("shows the same list with the same ticks, without building it again", async () => {
    const user = userEvent.setup();
    renderPage();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-05-28" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-08" } });
    await build(user);
    await user.click(await screen.findByRole("checkbox", { name: /ground beef/ }, T));
    cleanup();

    renderPage();

    expect(screen.getByRole("heading", { name: "Grocery List · May 28, 2026 – Jun 8, 2026" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /ground beef/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /tortillas/ })).not.toBeChecked();
    expect(screen.getByText("1/2 checked")).toBeInTheDocument();
    expect(screen.getByLabelText("From")).toHaveValue("2026-05-28");
    expect(screen.getByLabelText("To")).toHaveValue("2026-06-08");
    expect(buildGroceryItemsForRange).toHaveBeenCalledTimes(1);
  });

  it("reopens the Saved plans tab with the plan picked and its list", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    await build(user);
    await screen.findByText("lettuce", undefined, T);
    cleanup();

    renderPage();

    expect(screen.getByRole("tab", { name: "Saved plans" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByRole("button", { name: /^Lean week/ }, T)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: "Grocery List · Lean week" })).toBeInTheDocument();
    expect(buildGroceryItemsForSavedPlan).toHaveBeenCalledTimes(1);
  });

  it("doesn't bring back a list whose dates were changed before leaving", async () => {
    const user = userEvent.setup();
    renderPage();
    await build(user);
    await screen.findByText("tortillas", undefined, T);
    await user.click(screen.getByRole("button", { name: "Move dates forward a week" }));
    cleanup();

    renderPage();

    expect(screen.getByLabelText("From")).toHaveValue(NEXT_WEEK);
    expect(screen.queryByText("tortillas")).not.toBeInTheDocument();
  });
});

describe("GroceryPage — building from a saved plan", () => {
  it("builds from the chosen saved plan and shows its name and every item", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    await build(user);
    for (const item of SAVED_PLAN_ITEMS) {
      expect(await screen.findByText(item.ingredientName, undefined, T)).toBeInTheDocument();
    }
    expect(buildGroceryItemsForSavedPlan).toHaveBeenCalledWith("plan-saved");
    expect(buildGroceryItemsForRange).not.toHaveBeenCalled();

    expect(screen.getByRole("heading", { name: "Grocery List · Lean week" })).toBeInTheDocument();
  });

  it("clears the dates' list when switching sources and builds only from the saved plan", async () => {
    const user = userEvent.setup();
    renderPage();

    await build(user);
    expect(await screen.findByText("tortillas", undefined, T)).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    expect(screen.queryByText("tortillas")).not.toBeInTheDocument();

    await build(user);
    expect(await screen.findByText("lettuce", undefined, T)).toBeInTheDocument();
    expect(screen.queryByText("tortillas")).not.toBeInTheDocument();

    expect(buildGroceryItemsForSavedPlan).toHaveBeenCalledWith(SAVED_PLAN.id);
  });

  // The "← Back to dates" button was replaced by the Browse plans tabs:
  // each tab keeps its own choice, and the open tab is what gets built.
  it("switching back to the Calendar tab builds from the dates you had", async () => {
    const user = userEvent.setup();
    renderPage();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-05-28" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-08" } });

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    await user.click(screen.getByRole("tab", { name: "Calendar" }));

    expect(screen.getByLabelText("From")).toHaveValue("2026-05-28");
    await build(user);
    await waitFor(() =>
      expect(buildGroceryItemsForRange).toHaveBeenCalledWith("2026-05-28", "2026-06-08"), T
    );
    expect(buildGroceryItemsForSavedPlan).not.toHaveBeenCalled();
  });

  it("can't build from the Saved plans tab until a plan is picked", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeDisabled();
    expect(screen.queryByText("Pick a saved plan to build from.")).not.toBeInTheDocument();

    // Behavior change: clicking a plan only picks it (aria-pressed); its
    // meals preview opens from the separate arrow button instead.
    const plan = await screen.findByRole("button", { name: /^Lean week/ }, T);
    await user.click(plan);
    expect(plan).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Show meals in Lean week" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeEnabled();
  });

  it("opens and closes a plan's meals preview with its arrow, without picking it", async () => {
    vi.mocked(previewSavedMealPlan).mockResolvedValue([
      { dateIso: "2026-06-01", recipes: ["Chili", "Salad"] },
    ]);
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: "Show meals in Lean week" }, T));
    expect(await screen.findByText("Chili · Salad", undefined, T)).toBeInTheDocument();
    expect(previewSavedMealPlan).toHaveBeenCalledWith("plan-saved");
    expect(screen.getByRole("button", { name: /^Lean week/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Hide meals in Lean week" }));
    expect(screen.queryByText("Chili · Salad")).not.toBeInTheDocument();
  });

  it("clicking the picked plan again keeps it picked and keeps its built list", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    const plan = await screen.findByRole("button", { name: /^Lean week/ }, T);
    await user.click(plan);
    await build(user);
    expect(await screen.findByText("lettuce", undefined, T)).toBeInTheDocument();

    await user.click(plan);
    expect(plan).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("lettuce")).toBeInTheDocument();
  });

  it("puts Build below the saved plans list", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    const plan = await screen.findByRole("button", { name: /^Lean week/ }, T);
    const buildBtn = screen.getByRole("button", { name: "Build Grocery List" });
    expect(buildBtn.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it("keeps the picked plan when you switch tabs and come back", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    await user.click(screen.getByRole("tab", { name: "Calendar" }));
    await user.click(screen.getByRole("tab", { name: "Saved plans" }));

    expect(await screen.findByRole("button", { name: /^Lean week/ }, T)).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeEnabled();
  });
});

describe("GroceryPage — Browse plans card", () => {
  it("has the planner's heading and tabs, opening on Calendar", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Browse plans" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Saved plans" })).toHaveAttribute("aria-selected", "false");
  });

  // Coming back from the Saved Meal Plans page.
  it("opens on the Saved plans tab when asked to", () => {
    renderPage([{ pathname: "/grocery", state: { planBrowserTab: "saved" } }]);
    expect(screen.getByRole("tab", { name: "Saved plans" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("link", { name: "Manage saved plans" })).toBeInTheDocument();
  });

  it("keeps Build Grocery List visible under both tabs", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeInTheDocument();
    // The builder no longer puts an instruction card in the checklist area.
    expect(screen.queryByText(/pick dates or a saved plan under/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    expect(screen.getByRole("button", { name: "Build Grocery List" })).toBeInTheDocument();
  });
});

describe("GroceryPage — planned meal count", () => {
  const plannedMeal = (id: string, plannedFor: string): PlannedMeal => ({
    id,
    recipeId: `recipe-${id}`,
    recipeTitle: "Tacos",
    plannedFor,
    mealType: "dinner",
    servingsOverride: null,
    recipeServings: 4,
    effectiveServings: 4,
  });

  it("shows the meal count between the week arrows, above Build Grocery List", async () => {
    vi.mocked(listPlannedMealsBetween).mockResolvedValue([
      plannedMeal("a", THIS_WEEK),
      plannedMeal("b", THIS_WEEK),
      plannedMeal("c", THIS_WEEK),
    ]);
    renderPage();

    const count = await screen.findByText("3 planned meals in these dates", undefined, T);
    const back = screen.getByRole("button", { name: "Move dates back a week" });
    const forward = screen.getByRole("button", { name: "Move dates forward a week" });
    const buildButton = screen.getByRole("button", { name: "Build Grocery List" });
    expect(count.parentElement?.previousElementSibling).toBe(back);
    expect(count.parentElement?.nextElementSibling).toBe(forward);
    expect(count.compareDocumentPosition(buildButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The same meals the grocery list will be built from.
    expect(listPlannedMealsBetween).toHaveBeenCalledWith(THIS_WEEK, getWeekEndIso(THIS_WEEK));
  });

  it("uses the singular for one meal and omits the count for empty dates", async () => {
    vi.mocked(listPlannedMealsBetween).mockImplementation(async (start) =>
      start === THIS_WEEK ? [plannedMeal("a", THIS_WEEK)] : []
    );
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText("1 planned meal in these dates", undefined, T)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Move dates forward a week" }));
    await waitFor(() => {
      expect(listPlannedMealsBetween).toHaveBeenCalledWith(NEXT_WEEK, getWeekEndIso(NEXT_WEEK));
      expect(screen.queryByText(/counting planned meals|planned meals? in these dates/i)).not.toBeInTheDocument();
    }, T);
    expect(screen.queryByText(/no meals planned for these dates/i)).not.toBeInTheDocument();
  });

  it("updates when the dates change", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-05-28" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-06-08" } });

    await waitFor(() =>
      expect(listPlannedMealsBetween).toHaveBeenCalledWith("2026-05-28", "2026-06-08"), T
    );
  });

  // (The backwards-range case is gone: the picker can't produce one.)
  it("isn't shown for a saved plan", async () => {
    vi.mocked(listPlannedMealsBetween).mockResolvedValue([plannedMeal("a", THIS_WEEK)]);
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("1 planned meal in these dates", undefined, T);

    await user.click(screen.getByRole("tab", { name: "Saved plans" }));
    await user.click(await screen.findByRole("button", { name: /^Lean week/ }, T));
    expect(screen.queryByText(/planned for these dates|in these dates/)).not.toBeInTheDocument();
  });
});

describe("GroceryPage — picking the dates on a calendar", () => {
  beforeEach(() => {
    vi.mocked(searchSavedMealPlans).mockResolvedValue([]);
    vi.mocked(listPlannedMealsBetween).mockResolvedValue([]);
  });

  const pickDay = (iso: string) =>
    fireEvent.click(screen.getByRole("button", { name: `Day ${iso}` }));

  it("is always open under the date fields", () => {
    renderPage();
    expect(screen.getByTestId("meal-dates-calendar")).toBeInTheDocument();
  });

  it("fills From and To with two taps, sharing the panel's picking rules", () => {
    renderPage();

    pickDay("2026-05-18");
    // First tap: a single-day range, waiting for the last day.
    expect(screen.getByLabelText("From")).toHaveValue("2026-05-18");
    expect(screen.getByLabelText("To")).toHaveValue("2026-05-18");
    expect(screen.queryByText(/tap the last day/i)).not.toBeInTheDocument();

    pickDay("2026-05-24");
    expect(screen.getByLabelText("From")).toHaveValue("2026-05-18");
    expect(screen.getByLabelText("To")).toHaveValue("2026-05-24");
    // The calendar highlights what the inputs hold.
    expect(screen.getByTestId("meal-dates-calendar")).toHaveAttribute(
      "data-range",
      "2026-05-18..2026-05-24"
    );
  });

  it("an earlier tap starts the range over", () => {
    renderPage();
    pickDay("2026-05-20");
    pickDay("2026-05-18");
    expect(screen.getByLabelText("From")).toHaveValue("2026-05-18");
    expect(screen.getByLabelText("To")).toHaveValue("2026-05-18");
  });

  it("builds the grocery list from the picked dates", async () => {
    vi.mocked(buildGroceryItemsForRange).mockResolvedValue(RANGE_ITEMS);
    renderPage();
    pickDay("2026-05-18");
    pickDay("2026-05-24");

    fireEvent.click(screen.getByRole("button", { name: /build grocery list/i }));
    await waitFor(() =>
      expect(buildGroceryItemsForRange).toHaveBeenCalledWith("2026-05-18", "2026-05-24"), T
    );
  });

  it("editing a date input forgets a pending first tap", () => {
    renderPage();
    pickDay("2026-05-20");

    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-06-01" } });
    pickDay("2026-05-24");
    expect(screen.getByLabelText("From")).toHaveValue("2026-05-24");
    expect(screen.getByLabelText("To")).toHaveValue("2026-05-24");
  });
});

describe("GroceryPage — Kroger", () => {
  const WITH_STORE: Partial<UserPreferences> = {
    kroger: { store: { locationId: "01400943", name: "Kroger Hyde Park" }, fulfillment: "pickup" },
  };
  const product = (description: string, regularPrice: number | null, salePrice: number | null = null): KrogerProduct => ({
    productId: description,
    upc: "0001",
    description,
    brand: "Kroger",
    size: "",
    regularPrice,
    salePrice,
    stockLevel: "HIGH",
    availableFor: { pickup: true, delivery: true },
  imageUrl: null,
  });

  beforeEach(() => {
    vi.mocked(listKrogerPicks).mockResolvedValue([]);
    vi.mocked(getKrogerConnection).mockResolvedValue({ connected: true, connectedAt: "2026-12-07T00:00:00Z" });
    vi.mocked(addToKrogerCart).mockImplementation(async (items) => ({ added: items.length }));
    vi.mocked(saveKrogerPick).mockImplementation(async (_userId, ingredientId, product, quantity) => ({
      ingredientId,
      productId: product.productId,
      upc: product.upc,
      description: product.description,
      size: product.size,
      quantity,
    }));
    // RANGE_ITEMS are sorted by category: tortillas (bakery) then ground beef (meat).
    vi.mocked(matchKrogerProducts).mockResolvedValue({
      "0": { options: [product("Mission Flour Tortillas", 3.49)], total: 6 },
      "1": { options: [product("Kroger 80% Lean Ground Beef", 5.99, 4.99)], total: 1 },
    });
  });

  it("without a store, suggests setting one up instead of syncing", async () => {
    const user = userEvent.setup();
    renderPage();
    await build(user);
    await screen.findByText("tortillas", undefined, T);

    expect(screen.getByRole("link", { name: "Set up your store" })).toHaveAttribute("href", "/preferences#kroger");
    expect(screen.queryByRole("button", { name: "Sync with Kroger" })).not.toBeInTheDocument();
  });

  it("walks a sync: nothing searched until asked, then matches, prices, and a total that skips ticked items", async () => {
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await screen.findByText("tortillas", undefined, T);
    expect(matchKrogerProducts).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Sync with Kroger" }));

    expect(await screen.findByText("Mission Flour Tortillas", undefined, T)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+5 options" })).toBeInTheDocument();
    expect(screen.getByText("$4.99")).toBeInTheDocument();
    expect(matchKrogerProducts).toHaveBeenCalledWith("01400943", [
      { key: "0", term: "tortillas" },
      { key: "1", term: "ground beef" },
    ]);
    expect(screen.getByRole("status")).toHaveTextContent("Estimated total $8.48 for 2 items");

    await user.click(screen.getByRole("checkbox", { name: /ground beef/ }));
    expect(screen.getByRole("status")).toHaveTextContent("Estimated total $3.49 for 1 item ");
  });

  it("refreshes a synced list with new prices", async () => {
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));
    await screen.findByText("$3.49", undefined, T);

    vi.mocked(matchKrogerProducts).mockResolvedValue({
      "0": { options: [product("Mission Flour Tortillas", 2.99)], total: 6 },
      "1": { options: [product("Kroger 80% Lean Ground Beef", 5.99)], total: 1 },
    });
    await user.click(screen.getByRole("button", { name: "Refresh sync" }));

    expect(await screen.findByText("$2.99", undefined, T)).toBeInTheDocument();
    expect(matchKrogerProducts).toHaveBeenCalledTimes(2);
  });

  it("building again clears the sync", async () => {
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));
    await screen.findByText("Mission Flour Tortillas", undefined, T);

    await build(user);

    expect(await screen.findByRole("button", { name: "Sync with Kroger" }, T)).toBeInTheDocument();
    expect(screen.queryByText("Mission Flour Tortillas")).not.toBeInTheDocument();
  });

  it("shows why a sync failed and tries again", async () => {
    vi.mocked(matchKrogerProducts).mockRejectedValueOnce(new Error("Kroger is busy right now. Wait a minute and try again."));
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));

    expect(await screen.findByRole("alert", undefined, { timeout: 3000 })).toHaveTextContent("Kroger is busy");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Mission Flour Tortillas", undefined, T)).toBeInTheDocument();
  });

  it("passes over an out-of-stock match for one that's in stock, and labels one that can't be had", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({
      "0": {
        options: [
          { ...product("Out Of Stock Tortillas", 1.0), stockLevel: "TEMPORARILY_OUT_OF_STOCK" },
          product("Mission Flour Tortillas", 3.49),
        ],
        total: 6,
      },
      "1": { options: [{ ...product("Delivery Only Beef", 5.99), availableFor: { pickup: false, delivery: true } }], total: 1 },
    });
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));

    expect(await screen.findByText("Mission Flour Tortillas", undefined, T)).toBeInTheDocument();
    expect(screen.queryByText("Out Of Stock Tortillas")).not.toBeInTheDocument();
    expect(screen.getByText("Top match out of stock: showing next best")).toBeInTheDocument();
    expect(screen.getByText("Not available for pickup")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Estimated total $3.49 for 1 item at Kroger prices (1 not available right now)."
    );
  });

  it("walks picking another product: open the options, pick, change the quantity, and the total follows", async () => {
    vi.mocked(matchKrogerProducts).mockResolvedValue({
      "0": {
        options: [product("Mission Flour Tortillas", 3.49), product("Guerrero Corn Tortillas", 2.0)],
        total: 2,
      },
      "1": { options: [product("Kroger 80% Lean Ground Beef", 5.99)], total: 1 },
    });
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));
    expect(await screen.findByRole("status", undefined, T)).toHaveTextContent("Estimated total $9.48");

    await user.click(screen.getByRole("button", { name: "+1 option" }));
    const row = screen.getByRole("region", { name: "Kroger options for tortillas" });
    await user.click(within(row).getByRole("button", { name: /Guerrero Corn Tortillas/ }));
    await user.click(within(row).getByRole("button", { name: "One more" }));
    await user.click(within(row).getByRole("button", { name: "Done" }));

    expect(screen.queryByRole("region", { name: "Kroger options for tortillas" })).not.toBeInTheDocument();
    expect(screen.getByText("Your pick")).toBeInTheDocument();
    expect(screen.getByText("$4.00")).toBeInTheDocument();
    expect(screen.getByText("2 × $2.00")).toBeInTheDocument();
    // 2 × $2.00 + $5.99
    expect(screen.getByRole("status")).toHaveTextContent("Estimated total $9.99 for 2 items");
  });

  it("remembers picks: saved as they're made, and the next sync looks them up instead of searching", async () => {
    vi.mocked(buildGroceryItemsForRange).mockResolvedValue([
      { ...RANGE_ITEMS[0]!, ingredientId: "i-tortillas" },
      { ...RANGE_ITEMS[1]!, ingredientId: "i-beef" },
    ]);
    vi.mocked(listKrogerPicks).mockResolvedValue([
      { ingredientId: "i-beef", productId: "0002", upc: "0002", description: "Grass-fed Beef", size: "1 lb", quantity: 2 },
    ]);
    vi.mocked(matchKrogerProducts).mockResolvedValue({
      "0": {
        options: [product("Mission Flour Tortillas", 3.49), product("Guerrero Corn Tortillas", 2.0)],
        total: 2,
      },
      "1": { options: [product("Grass-fed Beef", 7.0)], total: 1, picked: true },
    });
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));

    // The remembered beef is looked up by its product, with its quantity.
    expect(await screen.findByText("Grass-fed Beef", undefined, T)).toBeInTheDocument();
    expect(listKrogerPicks).toHaveBeenCalledWith(TEST_USER_ID, ["i-tortillas", "i-beef"]);
    expect(matchKrogerProducts).toHaveBeenCalledWith("01400943", [
      { key: "0", term: "tortillas" },
      { key: "1", term: "ground beef", productId: "0002" },
    ]);
    expect(screen.getByText("2 × $7.00")).toBeInTheDocument();
    expect(screen.getByText("Your pick")).toBeInTheDocument();

    // Picking another tortilla saves it for next time.
    await user.click(screen.getByRole("button", { name: "+1 option" }));
    await user.click(screen.getByRole("button", { name: /Guerrero Corn Tortillas/ }));
    await waitFor(() =>
      expect(saveKrogerPick).toHaveBeenCalledWith(
        TEST_USER_ID,
        "i-tortillas",
        expect.objectContaining({ description: "Guerrero Corn Tortillas" }),
        1
      )
    );
  });

  it("adds the unticked items to the Kroger cart and links to it", async () => {
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));
    await user.click(await screen.findByRole("checkbox", { name: /ground beef/ }, T));

    await user.click(await screen.findByRole("button", { name: "Add 1 item to Kroger cart" }, T));

    expect(addToKrogerCart).toHaveBeenCalledWith([{ upc: "0001", quantity: 1 }], "pickup");
    expect(await screen.findByText(/Added 1 item to your Kroger cart/, undefined, T)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open your Kroger cart" })).toHaveAttribute(
      "href",
      "https://www.kroger.com/cart"
    );
  });

  it("asks to connect the Kroger account first, coming back to the grocery page", async () => {
    vi.mocked(getKrogerConnection).mockResolvedValue({ connected: false, connectedAt: null });
    vi.mocked(getKrogerSignInUrl).mockResolvedValue("https://api.kroger.com/v1/connect/oauth2/authorize?x=1");
    const user = userEvent.setup();
    renderPage(undefined, WITH_STORE);
    await build(user);
    await user.click(await screen.findByRole("button", { name: "Sync with Kroger" }, T));

    await user.click(await screen.findByRole("button", { name: "Connect Kroger account" }, T));

    await waitFor(() => expect(openExternalPage).toHaveBeenCalledWith("https://api.kroger.com/v1/connect/oauth2/authorize?x=1"));
    expect(readPendingSignIn()?.returnTo).toBe("/grocery");
    expect(addToKrogerCart).not.toHaveBeenCalled();
  });
});

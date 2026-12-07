import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import PreferencesPage from "../../../../features/preferences/pages/PreferencesPage";
import { preferencesKeys } from "../../../../features/preferences/queries";
import { DEFAULT_PREFERENCES, type UserPreferences } from "../../../../lib/preferences/types";
import { createTestQueryClient, renderWithProviders, TEST_USER_ID } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/preferences/api", () => ({
  getUserPreferences: vi.fn(),
  saveUserPreferences: vi.fn(),
  saveKrogerSettings: vi.fn(),
}));

vi.mock("../../../../features/kroger/api", () => ({
  searchKrogerStores: vi.fn(),
  getKrogerConnection: vi.fn(),
  getKrogerSignInUrl: vi.fn(),
  disconnectKroger: vi.fn(),
}));

import { getUserPreferences, saveKrogerSettings, saveUserPreferences } from "../../../../features/preferences/api";
import { getKrogerConnection, searchKrogerStores } from "../../../../features/kroger/api";

const T = { timeout: 1500 };

// The Kroger card reads the URL (to scroll to #kroger), so render in a router.
const inRouter = (path = "/preferences") => (
  <MemoryRouter initialEntries={[path]}>
    <PreferencesPage />
  </MemoryRouter>
);

const renderPage = (stored: UserPreferences = DEFAULT_PREFERENCES, path?: string) => {
  const client = createTestQueryClient();
  // As in the app: preferences are loaded before any app page opens.
  client.setQueryData(preferencesKeys.user(TEST_USER_ID), stored);
  renderWithProviders(inRouter(path), { client });
  return { client };
};

const saveButton = () => screen.getByRole("button", { name: "Save preferences" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getUserPreferences).mockResolvedValue(DEFAULT_PREFERENCES);
  vi.mocked(saveUserPreferences).mockImplementation(async (_userId, preferences) => ({
    ...DEFAULT_PREFERENCES,
    ...preferences,
  }));
});

describe("PreferencesPage", () => {
  it("shows the saved preferences in a Meal planning section, with nothing to save yet", () => {
    renderPage({ ...DEFAULT_PREFERENCES, weekStartsOn: 1, planningCadence: { unit: "week", count: 2 } });

    expect(screen.getByRole("heading", { level: 1, name: "Preferences" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Meal planning" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Every 2 weeks" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Monday" })).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });

  it("saves a quick choice and the week start, and updates the shared cache", async () => {
    const user = userEvent.setup();
    const { client } = renderPage();

    await user.click(screen.getByRole("radio", { name: "Every month" }));
    await user.click(screen.getByRole("radio", { name: "Monday" }));
    await user.click(saveButton());

    const expected = { weekStartsOn: 1, planningCadence: { unit: "month", count: 1 } };
    expect(saveUserPreferences).toHaveBeenCalledWith(TEST_USER_ID, expected);
    expect(await screen.findByText("Preferences saved.", undefined, T)).toBeInTheDocument();
    expect(client.getQueryData(preferencesKeys.user(TEST_USER_ID))).toEqual({ ...DEFAULT_PREFERENCES, ...expected });
    // Saved, so nothing left to save.
    expect(saveButton()).toBeDisabled();
  });

  it("walks a custom cadence: pick Custom, fix an invalid number, save it", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("radio", { name: "Custom" }));
    const count = screen.getByRole("spinbutton", { name: "How many" });
    fireEvent.change(count, { target: { value: "120" } });
    // The unit is a menu like the Recipes page's Add Recipe menu (it was a native select).
    await user.click(screen.getByRole("button", { name: "Unit: weeks" }));
    await user.click(screen.getByRole("menuitemradio", { name: "days" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unit: days" })).toBeInTheDocument();

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a whole number from 1 to 90 days.");
    expect(saveButton()).toBeDisabled();

    fireEvent.change(count, { target: { value: "10" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(saveButton());

    expect(saveUserPreferences).toHaveBeenCalledWith(TEST_USER_ID, {
      weekStartsOn: 0,
      planningCadence: { unit: "day", count: 10 },
    });
  });

  it("explains when the saved preferences couldn't load, without database jargon", async () => {
    vi.mocked(getUserPreferences).mockRejectedValue(new Error("Couldn't load your preferences."));
    renderWithProviders(inRouter());

    const alert = await screen.findByRole("alert", undefined, { timeout: 3000 });
    expect(alert).toHaveTextContent("Couldn't load your saved preferences, so the defaults are shown below.");
    // The defaults are on the form, ready to save.
    expect(screen.getByRole("radio", { name: "Every week" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Sunday" })).toBeChecked();
  });

  it("shows a friendly error when saving fails, and keeps the choice", async () => {
    const user = userEvent.setup();
    vi.mocked(saveUserPreferences).mockRejectedValue(new Error("Couldn't save your preferences. Try again."));
    renderPage();

    await user.click(screen.getByRole("radio", { name: "Monday" }));
    await user.click(saveButton());

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Couldn't save your preferences."));
    expect(screen.getByRole("radio", { name: "Monday" })).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });
});

describe("PreferencesPage — Kroger", () => {
  const HYDE_PARK = { locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave, Cincinnati, OH 45209" };
  const OAKLEY = { locationId: "01400376", name: "Kroger Oakley", address: "4613 Marburg Ave, Cincinnati, OH 45209" };
  const WITH_STORE: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    kroger: { store: { locationId: HYDE_PARK.locationId, name: HYDE_PARK.name }, fulfillment: "pickup" },
  };

  beforeEach(() => {
    vi.mocked(searchKrogerStores).mockResolvedValue([HYDE_PARK, OAKLEY]);
    vi.mocked(getKrogerConnection).mockResolvedValue({ connected: false, connectedAt: null });
    vi.mocked(saveKrogerSettings).mockImplementation(async (_userId, kroger) => ({ ...DEFAULT_PREFERENCES, kroger }));
  });

  const krogerSection = () => screen.getByRole("region", { name: "Kroger" });

  it("walks setting up a store: search by ZIP, choose, then pick delivery", async () => {
    const user = userEvent.setup();
    const { client } = renderPage();
    expect(krogerSection()).toHaveAttribute("id", "kroger");
    // No store yet: nothing about pickup or delivery.
    expect(screen.queryByRole("radio", { name: "Pickup" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("ZIP code"), "45209");
    await user.click(screen.getByRole("button", { name: "Find stores" }));
    await user.click(await screen.findByRole("button", { name: "Choose Kroger Hyde Park" }, T));

    expect(saveKrogerSettings).toHaveBeenCalledWith(TEST_USER_ID, {
      store: { locationId: "01400943", name: "Kroger Hyde Park" },
      fulfillment: "pickup",
    });
    expect(await screen.findByText("Kroger settings saved.", undefined, T)).toBeInTheDocument();
    expect(screen.getByText("Kroger Hyde Park")).toBeInTheDocument();
    // The picker closes once a store is chosen.
    expect(screen.queryByLabelText("ZIP code")).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Pickup" })).toBeChecked();
    // With a store, the Kroger account can be connected.
    expect(await screen.findByRole("button", { name: "Connect Kroger account" }, T)).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "Delivery" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "Delivery" })).toBeChecked(), T);
    expect(saveKrogerSettings).toHaveBeenLastCalledWith(TEST_USER_ID, {
      store: { locationId: "01400943", name: "Kroger Hyde Park" },
      fulfillment: "delivery",
    });
    expect(client.getQueryData<UserPreferences>(preferencesKeys.user(TEST_USER_ID))?.kroger.fulfillment).toBe(
      "delivery"
    );
  });

  it("changes to another store, or keeps the current one", async () => {
    const user = userEvent.setup();
    renderPage(WITH_STORE);

    await user.click(screen.getByRole("button", { name: "Change store" }));
    expect(screen.getByLabelText("ZIP code")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Keep this store" }));
    expect(screen.queryByLabelText("ZIP code")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Change store" }));
    await user.type(screen.getByLabelText("ZIP code"), "45209");
    await user.click(screen.getByRole("button", { name: "Find stores" }));
    await user.click(await screen.findByRole("button", { name: "Choose Kroger Oakley" }, T));

    expect(await screen.findByText("Kroger Oakley", undefined, T)).toBeInTheDocument();
    expect(screen.queryByText("Kroger Hyde Park")).not.toBeInTheDocument();
  });

  it("removes the store, which turns Kroger off", async () => {
    const user = userEvent.setup();
    renderPage(WITH_STORE);

    await user.click(screen.getByRole("button", { name: "Remove store" }));

    expect(saveKrogerSettings).toHaveBeenCalledWith(TEST_USER_ID, { store: null, fulfillment: "pickup" });
    expect(await screen.findByLabelText("ZIP code", undefined, T)).toBeInTheDocument();
    expect(screen.queryByText("Kroger Hyde Park")).not.toBeInTheDocument();
  });

  it("shows a friendly error when saving the store fails", async () => {
    vi.mocked(saveKrogerSettings).mockRejectedValue(new Error("Couldn't save your Kroger store. Try again."));
    const user = userEvent.setup();
    renderPage(WITH_STORE);

    await user.click(screen.getByRole("button", { name: "Remove store" }));

    expect(await screen.findByRole("alert", undefined, T)).toHaveTextContent("Couldn't save your Kroger store.");
    expect(screen.getByText("Kroger Hyde Park")).toBeInTheDocument();
  });

  it("scrolls to the Kroger card when linked to it (the grocery page's tip)", () => {
    // jsdom has no scrolling; stand in for it just for this test.
    const original = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      renderPage(DEFAULT_PREFERENCES, "/preferences#kroger");
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView.mock.contexts[0]).toBe(krogerSection());
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

import { screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import KrogerCallbackPage from "../../../../features/kroger/pages/KrogerCallbackPage";
import { readPendingSignIn, savePendingSignIn } from "../../../../features/kroger/utils/krogerSignIn";
import { renderWithProviders } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/kroger/api", () => ({
  connectKroger: vi.fn(),
}));

import { connectKroger } from "../../../../features/kroger/api";

const T = { timeout: 1500 };
const STATE = "state-0123456789abcdef";

function renderCallback(search: string) {
  renderWithProviders(
    <MemoryRouter initialEntries={[`/kroger/callback${search}`]}>
      <Routes>
        <Route path="/kroger/callback" element={<KrogerCallbackPage />} />
        <Route path="/grocery" element={<p>Grocery page</p>} />
        <Route path="/preferences" element={<p>Preferences page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(connectKroger).mockResolvedValue({ connected: true, connectedAt: "2026-12-07T00:00:00Z" });
});

describe("KrogerCallbackPage", () => {
  it("connects once with Kroger's code and goes back to where the user started", async () => {
    savePendingSignIn({ state: STATE, returnTo: "/grocery" });
    renderCallback(`?code=code-1&state=${STATE}`);

    expect(screen.getByRole("status")).toHaveTextContent("Connecting your Kroger account…");
    expect(await screen.findByText("Grocery page", undefined, T)).toBeInTheDocument();
    expect(connectKroger).toHaveBeenCalledTimes(1);
    expect(connectKroger).toHaveBeenCalledWith("code-1", `${window.location.origin}/kroger/callback`);
    expect(readPendingSignIn()).toBeNull();
  });

  it("refuses a code whose state doesn't match the sign-in this tab started", () => {
    savePendingSignIn({ state: STATE, returnTo: "/grocery" });
    renderCallback("?code=code-1&state=someone-elses-state");

    expect(screen.getByRole("alert")).toHaveTextContent("expired or wasn't started here");
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/grocery");
    expect(connectKroger).not.toHaveBeenCalled();
  });

  it("refuses a code when no sign-in was started in this tab", () => {
    renderCallback(`?code=code-1&state=${STATE}`);
    expect(screen.getByRole("alert")).toHaveTextContent("expired or wasn't started here");
    expect(connectKroger).not.toHaveBeenCalled();
  });

  it("says so when the user declined on Kroger's page", () => {
    savePendingSignIn({ state: STATE, returnTo: "/preferences" });
    renderCallback(`?error=access_denied&state=${STATE}`);

    expect(screen.getByRole("alert")).toHaveTextContent("Kroger wasn't connected.");
    expect(connectKroger).not.toHaveBeenCalled();
  });

  it("shows the reason when connecting fails, with a way back", async () => {
    vi.mocked(connectKroger).mockRejectedValue(new Error("That Kroger sign-in didn't work or has expired."));
    savePendingSignIn({ state: STATE, returnTo: "/preferences" });
    renderCallback(`?code=used&state=${STATE}`);

    expect(await screen.findByRole("alert", undefined, T)).toHaveTextContent("didn't work or has expired");
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute("href", "/preferences");
  });
});

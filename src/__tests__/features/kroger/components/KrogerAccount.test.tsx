import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerAccount from "../../../../features/kroger/components/KrogerAccount";
import { readPendingSignIn } from "../../../../features/kroger/utils/krogerSignIn";
import { renderWithProviders } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/kroger/api", () => ({
  getKrogerConnection: vi.fn(),
  getKrogerSignInUrl: vi.fn(),
  disconnectKroger: vi.fn(),
}));

vi.mock("../../../../lib/openExternalPage", () => ({ openExternalPage: vi.fn() }));

import { disconnectKroger, getKrogerConnection, getKrogerSignInUrl } from "../../../../features/kroger/api";
import { openExternalPage } from "../../../../lib/openExternalPage";

const T = { timeout: 1500 };
const SIGN_IN_PAGE = "https://api.kroger.com/v1/connect/oauth2/authorize?state=x";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getKrogerConnection).mockResolvedValue({ connected: false, connectedAt: null });
  vi.mocked(getKrogerSignInUrl).mockResolvedValue(SIGN_IN_PAGE);
  vi.mocked(disconnectKroger).mockResolvedValue({ connected: false, connectedAt: null });
});

describe("KrogerAccount", () => {
  it("sends the user to Kroger's sign-in page, remembering where to come back", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KrogerAccount returnTo="/preferences" />);

    await user.click(await screen.findByRole("button", { name: "Connect Kroger account" }, T));

    expect(await screen.findByRole("button", { name: "Opening Kroger…" }, T)).toBeDisabled();
    expect(openExternalPage).toHaveBeenCalledWith(SIGN_IN_PAGE);
    expect(readPendingSignIn()?.returnTo).toBe("/preferences");
  });

  it("shows a connected account and disconnects it", async () => {
    vi.mocked(getKrogerConnection).mockResolvedValue({ connected: true, connectedAt: "2026-12-07T00:00:00Z" });
    const user = userEvent.setup();
    renderWithProviders(<KrogerAccount returnTo="/preferences" />);

    expect(await screen.findByText(/Connected\. Items can be added/, undefined, T)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Disconnect" }));

    expect(await screen.findByRole("button", { name: "Connect Kroger account" }, T)).toBeInTheDocument();
    expect(disconnectKroger).toHaveBeenCalledTimes(1);
  });

  it("shows why connecting couldn't start", async () => {
    vi.mocked(getKrogerSignInUrl).mockRejectedValue(new Error("This site can't connect to Kroger."));
    const user = userEvent.setup();
    renderWithProviders(<KrogerAccount returnTo="/preferences" />);

    await user.click(await screen.findByRole("button", { name: "Connect Kroger account" }, T));

    expect(await screen.findByRole("alert", undefined, T)).toHaveTextContent("This site can't connect to Kroger.");
    expect(openExternalPage).not.toHaveBeenCalled();
  });
});

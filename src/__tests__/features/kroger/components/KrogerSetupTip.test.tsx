import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import KrogerSetupTip from "../../../../features/kroger/components/KrogerSetupTip";
import { renderWithProviders } from "../../../utils/renderWithProviders";

const renderTip = () =>
  renderWithProviders(
    <MemoryRouter>
      <KrogerSetupTip />
    </MemoryRouter>
  );

describe("KrogerSetupTip", () => {
  it("links to the Kroger settings and stays hidden once dismissed", async () => {
    const user = userEvent.setup();
    const { unmount } = renderTip();

    expect(screen.getByRole("link", { name: "Set up your store" })).toHaveAttribute("href", "/preferences#kroger");
    await user.click(screen.getByRole("button", { name: "Dismiss Kroger tip" }));
    expect(screen.queryByRole("complementary", { name: "Shop at Kroger" })).not.toBeInTheDocument();

    unmount();
    renderTip();
    expect(screen.queryByRole("link", { name: "Set up your store" })).not.toBeInTheDocument();
  });
});

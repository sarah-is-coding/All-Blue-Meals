import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerStorePicker from "../../../../features/kroger/components/KrogerStorePicker";
import { renderWithProviders } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/kroger/api", () => ({
  searchKrogerStores: vi.fn(),
}));

import { searchKrogerStores } from "../../../../features/kroger/api";

const T = { timeout: 1500 };
const HYDE_PARK = { locationId: "01400943", name: "Kroger Hyde Park", address: "3760 Paxton Ave, Cincinnati, OH 45209" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(searchKrogerStores).mockResolvedValue([HYDE_PARK]);
});

describe("KrogerStorePicker", () => {
  it("searches the ZIP code and reports the chosen store", async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    renderWithProviders(<KrogerStorePicker onChoose={onChoose} />);

    await user.type(screen.getByLabelText("ZIP code"), "45209");
    await user.click(screen.getByRole("button", { name: "Find stores" }));

    expect(await screen.findByText("3760 Paxton Ave, Cincinnati, OH 45209", undefined, T)).toBeInTheDocument();
    expect(searchKrogerStores).toHaveBeenCalledWith("45209");
    await user.click(screen.getByRole("button", { name: "Choose Kroger Hyde Park" }));
    expect(onChoose).toHaveBeenCalledWith(HYDE_PARK);
  });

  it("asks for 5 digits without searching", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KrogerStorePicker onChoose={vi.fn()} />);

    await user.type(screen.getByLabelText("ZIP code"), "452");
    await user.click(screen.getByRole("button", { name: "Find stores" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a 5-digit ZIP code.");
    expect(screen.getByLabelText("ZIP code")).toHaveAttribute("aria-invalid", "true");
    expect(searchKrogerStores).not.toHaveBeenCalled();
  });

  it("says so when there are no stores nearby", async () => {
    vi.mocked(searchKrogerStores).mockResolvedValue([]);
    const user = userEvent.setup();
    renderWithProviders(<KrogerStorePicker onChoose={vi.fn()} />);

    await user.type(screen.getByLabelText("ZIP code"), "99950");
    await user.click(screen.getByRole("button", { name: "Find stores" }));

    expect(await screen.findByText(/No Kroger-family stores within 25 miles of 99950/, undefined, T)).toBeInTheDocument();
  });

  it("shows the function's message when the search fails", async () => {
    vi.mocked(searchKrogerStores).mockRejectedValue(new Error("Kroger is busy right now. Wait a minute and try again."));
    const user = userEvent.setup();
    renderWithProviders(<KrogerStorePicker onChoose={vi.fn()} />);

    await user.type(screen.getByLabelText("ZIP code"), "45209");
    await user.click(screen.getByRole("button", { name: "Find stores" }));

    expect(await screen.findByRole("alert", undefined, { timeout: 3000 })).toHaveTextContent("Kroger is busy right now.");
  });

  it("can't choose while a choice is being saved", async () => {
    const user = userEvent.setup();
    renderWithProviders(<KrogerStorePicker onChoose={vi.fn()} choosing />);

    await user.type(screen.getByLabelText("ZIP code"), "45209");
    await user.click(screen.getByRole("button", { name: "Find stores" }));

    expect(await screen.findByRole("button", { name: "Choose Kroger Hyde Park" }, T)).toBeDisabled();
  });
});

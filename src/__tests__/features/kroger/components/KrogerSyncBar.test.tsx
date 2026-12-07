import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerSyncBar from "../../../../features/kroger/components/KrogerSyncBar";

type BarProps = Parameters<typeof KrogerSyncBar>[0];
const props = (overrides: Partial<BarProps> = {}): BarProps => ({
  storeName: "Kroger Hyde Park",
  synced: false,
  syncing: false,
  error: null,
  estimate: null,
  truncated: false,
  onSync: vi.fn(),
  ...overrides,
});

describe("KrogerSyncBar", () => {
  it("shows the store and syncs when asked", async () => {
    const user = userEvent.setup();
    const onSync = vi.fn();
    render(<KrogerSyncBar {...props({ onSync })} />);

    expect(screen.getByText("Kroger Hyde Park", { exact: false })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Find at Kroger" }));
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it("shows the estimated total, and items without a price, once synced", () => {
    render(<KrogerSyncBar {...props({ synced: true, estimate: { total: 43.18, priced: 12, unpriced: 2, unavailable: 0 } })} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Estimated total $43.18 for 12 items at Kroger prices, plus 2 items without a price."
    );
  });

  it("refreshes once synced", async () => {
    const user = userEvent.setup();
    const onSync = vi.fn();
    render(<KrogerSyncBar {...props({ synced: true, onSync, estimate: { total: 1, priced: 1, unpriced: 0, unavailable: 0 } })} />);

    await user.click(screen.getByRole("button", { name: "Refresh prices" }));
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it("offers to try again after an error, and notes a long list", () => {
    render(<KrogerSyncBar {...props({ synced: true, error: "Kroger is busy right now.", truncated: true })} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Kroger is busy right now.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled();
    expect(screen.getByText("Kroger matches the first 60 items on a list.")).toBeInTheDocument();
  });

  it("can't sync twice at once", () => {
    render(<KrogerSyncBar {...props({ syncing: true })} />);
    expect(screen.getByRole("button", { name: "Finding…" })).toBeDisabled();
  });
});

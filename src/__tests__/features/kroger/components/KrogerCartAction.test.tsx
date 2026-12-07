import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerCartAction from "../../../../features/kroger/components/KrogerCartAction";

type ActionProps = Parameters<typeof KrogerCartAction>[0];
const props = (overrides: Partial<ActionProps> = {}): ActionProps => ({
  plan: { items: [{ upc: "1", quantity: 1 }], itemCount: 12, unavailable: 0, merged: 0 },
  connected: true,
  adding: false,
  added: null,
  error: null,
  connecting: false,
  onAdd: vi.fn(),
  onConnect: vi.fn(),
  ...overrides,
});

describe("KrogerCartAction", () => {
  it("adds the items when connected", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<KrogerCartAction {...props({ onAdd })} />);
    await user.click(screen.getByRole("button", { name: "Add 12 items to Kroger cart" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it("says what was added and links to the Kroger cart to check out", () => {
    render(<KrogerCartAction {...props({ added: 12 })} />);
    expect(screen.getByRole("status")).toHaveTextContent("Added 12 items to your Kroger cart.");
    const link = screen.getByRole("link", { name: "Open your Kroger cart" });
    expect(link).toHaveAttribute("href", "https://www.kroger.com/cart");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("button", { name: "Add 12 items again" })).toBeEnabled();
  });

  it("explains items left out or added once", () => {
    render(<KrogerCartAction {...props({ plan: { items: [], itemCount: 10, unavailable: 2, merged: 1 } })} />);
    expect(screen.getByText("2 items not available right now won't be added.")).toBeInTheDocument();
    expect(screen.getByText("1 item shares a product with another item, so it's added once.")).toBeInTheDocument();
  });

  it("offers to connect the Kroger account when it isn't", async () => {
    const user = userEvent.setup();
    const onConnect = vi.fn();
    render(<KrogerCartAction {...props({ connected: false, onConnect })} />);
    await user.click(screen.getByRole("button", { name: "Connect Kroger account" }));
    expect(onConnect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: /Add/ })).not.toBeInTheDocument();
  });

  it("can't add twice at once, or add nothing", () => {
    const { rerender } = render(<KrogerCartAction {...props({ adding: true })} />);
    expect(screen.getByRole("button", { name: "Adding…" })).toBeDisabled();
    rerender(<KrogerCartAction {...props({ plan: { items: [], itemCount: 0, unavailable: 0, merged: 0 } })} />);
    expect(screen.getByRole("button", { name: "Nothing to add" })).toBeDisabled();
  });

  it("waits while the account is checked", () => {
    render(<KrogerCartAction {...props({ connected: null })} />);
    expect(screen.getByText("Checking your Kroger account…")).toBeInTheDocument();
  });
});

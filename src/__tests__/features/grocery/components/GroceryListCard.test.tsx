import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../../utils/renderWithProviders";
import GroceryListCard from "../../../../features/grocery/components/GroceryListCard";
import type { GroceryItemDraft } from "../../../../features/grocery/types";

const ITEMS: GroceryItemDraft[] = [
  { ingredientName: "tortillas", quantity: "8", unit: "", category: "bakery_bread", substitutes: [] },
  { ingredientName: "ground beef", quantity: "1", unit: "lb", category: "meat_seafood", substitutes: [] },
];

const BUILT_AT = new Date(2026, 11, 6, 15, 12).getTime();

function renderCard({
  items = ITEMS,
  checked = new Set<number>(),
  onToggle = vi.fn(),
}: { items?: GroceryItemDraft[]; checked?: ReadonlySet<number>; onToggle?: (index: number, isChecked: boolean) => void } = {}) {
  renderWithProviders(
    <GroceryListCard
      items={items}
      sourceLabel="May 24, 2026 – May 30, 2026"
      builtAt={BUILT_AT}
      checked={checked}
      onToggle={onToggle}
    />
  );
}

describe("GroceryListCard", () => {
  it("titles the list by its source and shows when it was built and the checked count", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: "Grocery List · May 24, 2026 – May 30, 2026" })).toBeInTheDocument();
    expect(screen.getByText(/^Built Dec 6/)).toBeInTheDocument();
    expect(screen.getByText("0/2 checked")).toBeInTheDocument();
  });

  // Behavior change: ticks moved from the card's own state to the page
  // (useGroceryList), so they can be kept on the device. The card shows the
  // ticks it's given and reports clicks.
  it("shows the ticks it's given and reports a tick by item index", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderCard({ checked: new Set([1]), onToggle });

    expect(screen.getByRole("checkbox", { name: /ground beef/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /tortillas/ })).not.toBeChecked();
    expect(screen.getByText("1/2 checked")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: /tortillas/ }));
    expect(onToggle).toHaveBeenCalledWith(0, true);
    await user.click(screen.getByRole("checkbox", { name: /ground beef/ }));
    expect(onToggle).toHaveBeenCalledWith(1, false);
  });

  it("explains an empty list", () => {
    renderCard({ items: [] });
    expect(screen.getByText(/No ingredients found/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});

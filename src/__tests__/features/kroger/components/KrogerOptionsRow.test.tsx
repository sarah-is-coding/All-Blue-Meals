import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerOptionsRow from "../../../../features/kroger/components/KrogerOptionsRow";
import type { KrogerProduct } from "../../../../features/kroger/types";
import { renderWithProviders } from "../../../utils/renderWithProviders";

vi.mock("../../../../features/kroger/api", () => ({
  getKrogerProductOptions: vi.fn(),
}));

import { getKrogerProductOptions } from "../../../../features/kroger/api";

const T = { timeout: 1500 };

const product = (productId: string, overrides: Partial<KrogerProduct> = {}): KrogerProduct => ({
  productId,
  upc: "1",
  description: `Butter ${productId}`,
  brand: "",
  size: "1 lb",
  regularPrice: 4,
  salePrice: null,
  stockLevel: "HIGH",
  availableFor: { pickup: true, delivery: true },
  imageUrl: `https://www.kroger.com/product/images/medium/front/${productId}`,
  ...overrides,
});

// jsdom has no IntersectionObserver: capture the row's, to scroll "to the end".
let reachEnd: (() => void) | null = null;
class FakeObserver {
  constructor(callback: IntersectionObserverCallback) {
    reachEnd = () => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
  }
  observe() {}
  disconnect() {}
}

beforeEach(() => {
  vi.clearAllMocks();
  reachEnd = null;
  vi.stubGlobal("IntersectionObserver", FakeObserver);
});
afterEach(() => vi.unstubAllGlobals());

function renderRow(overrides: Partial<Parameters<typeof KrogerOptionsRow>[0]> = {}) {
  const props = {
    id: "opts",
    itemName: "butter",
    locationId: "01400943",
    firstPage: { options: [product("a"), product("b", { stockLevel: "TEMPORARILY_OUT_OF_STOCK" })], total: 12 },
    fulfillment: "pickup" as const,
    selectedProductId: "a",
    quantity: 1,
    onPick: vi.fn(),
    onQuantityChange: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  renderWithProviders(<KrogerOptionsRow {...props} />);
  return props;
}

describe("KrogerOptionsRow", () => {
  it("shows the item's products as cards with photos, the current pick marked", () => {
    renderRow();
    const region = screen.getByRole("region", { name: "Kroger options for butter" });
    expect(region).toHaveAttribute("id", "opts");
    const picked = screen.getByRole("button", { name: /Butter a/ });
    expect(picked).toHaveAttribute("aria-pressed", "true");
    expect(picked.querySelector("img")).toHaveAttribute("loading", "lazy");
    expect(screen.getByRole("button", { name: /Butter b/ })).toHaveTextContent("Out of stock");
  });

  it("picks a product when its card is tapped", async () => {
    const user = userEvent.setup();
    const { onPick } = renderRow();
    await user.click(screen.getByRole("button", { name: /Butter b/ }));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ productId: "b" }));
  });

  it("loads more products when scrolled to the end", async () => {
    vi.mocked(getKrogerProductOptions).mockResolvedValue({ options: [product("c"), product("d")], total: 12 });
    renderRow();

    act(() => reachEnd?.());

    expect(await screen.findByRole("button", { name: /Butter d/ }, T)).toBeInTheDocument();
    expect(getKrogerProductOptions).toHaveBeenCalledWith("01400943", "butter", 2);
  });

  it("searches other products", async () => {
    vi.mocked(getKrogerProductOptions).mockResolvedValue({
      options: [product("p", { description: "Plugra European Butter" })],
      total: 1,
    });
    const user = userEvent.setup();
    renderRow();

    await user.type(screen.getByLabelText("Search Kroger"), "plugra");

    expect(await screen.findByRole("button", { name: /Plugra European Butter/ }, T)).toBeInTheDocument();
    expect(getKrogerProductOptions).toHaveBeenCalledWith("01400943", "plugra", 0);
    expect(screen.queryByRole("button", { name: /Butter a/ })).not.toBeInTheDocument();
  });

  it("changes the quantity within 1 and 99, and closes with Done or Escape", async () => {
    const user = userEvent.setup();
    const { onQuantityChange, onClose } = renderRow({ quantity: 1 });

    expect(screen.getByRole("button", { name: "One fewer" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "One more" }));
    expect(onQuantityChange).toHaveBeenCalledWith(2);

    await user.click(screen.getByRole("button", { name: "Done" }));
    fireEvent.keyDown(screen.getByRole("region"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("invites a search when nothing matched the item", () => {
    renderRow({ firstPage: { options: [], total: 0 } });
    expect(screen.getByText("Search for this item at Kroger.")).toBeInTheDocument();
  });

  it("ends with a pointer to search when Kroger has more than the row loads", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => product(`p${i}`));
    renderRow({ firstPage: { options: fifty, total: 476 } });
    expect(screen.getByText("Not here? Search above for something more specific.")).toBeInTheDocument();
  });
});

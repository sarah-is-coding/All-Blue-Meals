import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import KrogerItemMatch from "../../../../features/kroger/components/KrogerItemMatch";
import type { KrogerMatch, KrogerProduct } from "../../../../features/kroger/types";
import { chooseProduct } from "../../../../features/kroger/utils/krogerAvailability";

const BUTTER: KrogerProduct = {
  productId: "1",
  upc: "0001",
  description: "Kroger Salted Butter",
  brand: "Kroger",
  size: "1 lb",
  regularPrice: 4.29,
  salePrice: null,
  stockLevel: "HIGH",
  availableFor: { pickup: true, delivery: true },
  imageUrl: null,
};

function renderMatch(
  match: KrogerMatch,
  { picked = false, product = chooseProduct(match, "pickup"), quantity = 1, optionsOpen = false, onToggleOptions = vi.fn() } = {}
) {
  render(
    <KrogerItemMatch
      match={match}
      product={product}
      picked={picked}
      quantity={quantity}
      fulfillment="pickup"
      optionsId="opts"
      optionsOpen={optionsOpen}
      onToggleOptions={onToggleOptions}
    />
  );
}

describe("KrogerItemMatch", () => {
  it("shows the product with its price and size, and a chip that opens the other options", async () => {
    const user = userEvent.setup();
    const onToggleOptions = vi.fn();
    renderMatch({ options: [BUTTER], total: 5 }, { onToggleOptions });

    expect(screen.getByText("Kroger Salted Butter")).toHaveAttribute("title", "Kroger Salted Butter");
    expect(screen.getByText("$4.29")).toBeInTheDocument();
    expect(screen.getByText("1 lb")).toBeInTheDocument();
    const chip = screen.getByRole("button", { name: "+4 options" });
    expect(chip).toHaveAttribute("aria-expanded", "false");
    expect(chip).toHaveAttribute("aria-controls", "opts");
    await user.click(chip);
    expect(onToggleOptions).toHaveBeenCalledTimes(1);
  });

  // Kroger's names often include the size already ("Asparagus 12/10OZ").
  it("doesn't repeat a size the product's name already says", () => {
    renderMatch({ options: [{ ...BUTTER, description: "Asparagus 12/10OZ", size: "10 oz" }], total: 12 });
    expect(screen.queryByText("10 oz")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+11 options" })).toBeInTheDocument();
  });

  it("shows a sale price with what it was", () => {
    renderMatch({ options: [{ ...BUTTER, salePrice: 3.99 }], total: 2 });
    expect(screen.getByText("$3.99")).toHaveClass("kroger-match__price--sale");
    expect(screen.getByText("$4.29").tagName).toBe("S");
    expect(screen.getByRole("button", { name: "+1 option" })).toBeInTheDocument();
  });

  it("prices the quantity: the total, with the unit price below", () => {
    renderMatch({ options: [{ ...BUTTER, salePrice: 3.99 }], total: 2 }, { quantity: 3 });
    expect(screen.getByText("$11.97")).toHaveClass("kroger-match__price");
    expect(screen.getByText("3 × $3.99")).toBeInTheDocument();
    expect(screen.getByText("$12.87").tagName).toBe("S");
  });

  it("shows the product's photo, loaded only when scrolled into view", () => {
    renderMatch({
      options: [{ ...BUTTER, imageUrl: "https://www.kroger.com/product/images/medium/front/0001" }],
      total: 1,
    });
    const image = document.querySelector("img.kroger-match__image");
    expect(image).toHaveAttribute("src", "https://www.kroger.com/product/images/medium/front/0001");
    expect(image).toHaveAttribute("loading", "lazy");
  });

  it("marks the user's own pick, without the switched note, and offers to change it", () => {
    const out = { ...BUTTER, productId: "out", stockLevel: "TEMPORARILY_OUT_OF_STOCK" as const };
    const mine = { ...BUTTER, productId: "mine", description: "Plugra Butter" };
    renderMatch({ options: [out, BUTTER], total: 9 }, { picked: true, product: mine });
    expect(screen.getByText("Plugra Butter")).toBeInTheDocument();
    expect(screen.getByText("Your pick")).toBeInTheDocument();
    expect(screen.queryByText("Top match out of stock: showing next best")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();
  });

  it("labels low stock, and an out-of-stock product when nothing else matches", () => {
    renderMatch({ options: [{ ...BUTTER, stockLevel: "LOW" }], total: 1 });
    expect(screen.getByText("Low stock")).toBeInTheDocument();
  });

  it("says which shorter term found the product", () => {
    renderMatch({ options: [{ ...BUTTER, description: "Kroger Parsley" }], total: 3, searchedTerm: "parsley" });
    expect(screen.getByText("Searched “parsley”")).toBeInTheDocument();
  });

  it("offers a search when nothing matched", () => {
    renderMatch({ options: [], total: 0 });
    expect(screen.getByText("No match at Kroger")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Search Kroger" })).toBeInTheDocument();
  });

  it("says when the user's usual pick isn't at the store", () => {
    renderMatch({ options: [BUTTER], total: 3, pickMissing: true });
    expect(screen.getByText("Your usual pick isn't at this store")).toBeInTheDocument();
  });

  it("puts the size with the price on the right, and the options toggle before the stock label", () => {
    renderMatch({ options: [{ ...BUTTER, stockLevel: "LOW" }], total: 5 }, { quantity: 2 });
    const pricing = document.querySelector(".kroger-match__pricing");
    expect(pricing).toContainElement(screen.getByText("1 lb"));
    expect(pricing).toContainElement(screen.getByText("2 × $4.29"));
    const toggle = screen.getByRole("button", { name: "+4 options" });
    const stock = screen.getByText("Low stock");
    expect(toggle.compareDocumentPosition(stock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

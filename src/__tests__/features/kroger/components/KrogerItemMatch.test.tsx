import { render, screen } from "@testing-library/react";
import KrogerItemMatch from "../../../../features/kroger/components/KrogerItemMatch";
import type { KrogerProduct } from "../../../../features/kroger/types";

const BUTTER: KrogerProduct = {
  productId: "1",
  upc: "0001",
  description: "Kroger Salted Butter",
  brand: "Kroger",
  size: "1 lb",
  regularPrice: 4.29,
  salePrice: null,
};

describe("KrogerItemMatch", () => {
  it("shows the top product with its price, size, and how many other options", () => {
    render(<KrogerItemMatch match={{ options: [BUTTER], total: 5 }} />);
    expect(screen.getByText("Kroger Salted Butter")).toHaveAttribute("title", "Kroger Salted Butter");
    expect(screen.getByText("$4.29")).toBeInTheDocument();
    expect(screen.getByText("1 lb")).toBeInTheDocument();
    expect(screen.getByText("+4 options")).toBeInTheDocument();
    expect(screen.queryByText(/was/)).not.toBeInTheDocument();
  });

  // Kroger's names often include the size already ("Asparagus 12/10OZ").
  it("doesn't repeat a size the product's name already says", () => {
    render(<KrogerItemMatch match={{ options: [{ ...BUTTER, description: "Asparagus 12/10OZ", size: "10 oz" }], total: 12 }} />);
    expect(screen.queryByText("10 oz")).not.toBeInTheDocument();
    expect(screen.getByText("+11 options")).toBeInTheDocument();
  });

  it("shows a sale price with what it was", () => {
    render(<KrogerItemMatch match={{ options: [{ ...BUTTER, salePrice: 3.99 }], total: 2 }} />);
    expect(screen.getByText("$3.99")).toHaveClass("kroger-match__price--sale");
    expect(screen.getByText("$4.29").tagName).toBe("S");
    expect(screen.getByText("+1 option")).toBeInTheDocument();
  });

  it("says when Kroger has no price or no match", () => {
    const { rerender } = render(<KrogerItemMatch match={{ options: [{ ...BUTTER, regularPrice: null }], total: 1 }} />);
    expect(screen.getByText("No price")).toBeInTheDocument();
    expect(screen.queryByText(/option/)).not.toBeInTheDocument();
    rerender(<KrogerItemMatch match={{ options: [], total: 0 }} />);
    expect(screen.getByText("No match at Kroger")).toBeInTheDocument();
  });
});

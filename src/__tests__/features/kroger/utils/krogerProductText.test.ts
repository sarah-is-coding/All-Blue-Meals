import { sizeLabel } from "../../../../features/kroger/utils/krogerProductText";

describe("sizeLabel", () => {
  it("shows the size when the name doesn't say it", () => {
    expect(sizeLabel({ description: "Kroger Salted Butter", size: "1 lb" })).toBe("1 lb");
  });

  it("hides a size the name already includes, however it's spaced or cased", () => {
    expect(sizeLabel({ description: "Asparagus 12/10OZ", size: "10 oz" })).toBe("");
    expect(sizeLabel({ description: "Milk 1/2 Gal", size: "1/2 gal" })).toBe("");
  });

  it("is empty without a size", () => {
    expect(sizeLabel({ description: "Bananas", size: "  " })).toBe("");
  });
});

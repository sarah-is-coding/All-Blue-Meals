import { dismissKrogerTip, isKrogerTipDismissed } from "../../../../features/kroger/utils/krogerTip";

describe("Kroger tip dismissal", () => {
  it("is remembered per user on this device", () => {
    expect(isKrogerTipDismissed("user-1")).toBe(false);
    dismissKrogerTip("user-1");
    expect(isKrogerTipDismissed("user-1")).toBe(true);
    expect(isKrogerTipDismissed("user-2")).toBe(false);
  });

  it("does nothing without a user", () => {
    dismissKrogerTip(null);
    expect(isKrogerTipDismissed(null)).toBe(false);
  });
});

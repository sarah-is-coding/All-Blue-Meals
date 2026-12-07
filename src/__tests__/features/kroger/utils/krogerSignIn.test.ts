import {
  clearPendingSignIn,
  createSignInState,
  krogerCallbackUrl,
  readPendingSignIn,
  safeReturnTo,
  savePendingSignIn,
} from "../../../../features/kroger/utils/krogerSignIn";

describe("Kroger sign-in in the browser", () => {
  it("makes a different 32-character URL-safe state each time", () => {
    const a = createSignInState();
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(createSignInState()).not.toBe(a);
  });

  it("builds the callback URL on this site", () => {
    expect(krogerCallbackUrl("https://www.allbluemeals.com")).toBe("https://www.allbluemeals.com/kroger/callback");
    expect(krogerCallbackUrl()).toBe(`${window.location.origin}/kroger/callback`);
  });

  it("keeps the pending sign-in until cleared", () => {
    savePendingSignIn({ state: "s".repeat(32), returnTo: "/grocery" });
    expect(readPendingSignIn()).toEqual({ state: "s".repeat(32), returnTo: "/grocery" });
    expect(readPendingSignIn()).not.toBeNull();
    clearPendingSignIn();
    expect(readPendingSignIn()).toBeNull();
  });

  it("is nothing when storage holds something odd", () => {
    window.sessionStorage.setItem("planmymeals:kroger:sign-in", "{oops");
    expect(readPendingSignIn()).toBeNull();
    window.sessionStorage.setItem("planmymeals:kroger:sign-in", JSON.stringify({ state: "" }));
    expect(readPendingSignIn()).toBeNull();
  });

  it("only returns to pages in this app", () => {
    expect(safeReturnTo("/grocery")).toBe("/grocery");
    expect(safeReturnTo("//evil.example")).toBe("/preferences");
    expect(safeReturnTo("https://evil.example")).toBe("/preferences");
    expect(safeReturnTo(undefined)).toBe("/preferences");
  });
});

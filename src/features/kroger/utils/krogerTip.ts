// The grocery page's "Shop at Kroger?" tip, once dismissed, stays hidden on
// this device for that user (docs/kroger-integration.md, P1).

const keyFor = (userId: string) => `planmymeals:kroger:tip-dismissed:${userId}`;

export function isKrogerTipDismissed(userId: string | null): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(keyFor(userId)) === "1";
  } catch {
    return false;
  }
}

export function dismissKrogerTip(userId: string | null): void {
  if (!userId || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(keyFor(userId), "1");
  } catch {
    // Storage blocked: the tip just comes back next time.
  }
}

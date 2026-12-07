import { useState } from "react";
import { Link } from "react-router-dom";
import { useCurrentUserId } from "../../../lib/auth/sessionContext";
import { dismissKrogerTip, isKrogerTipDismissed } from "../utils/krogerTip";

/**
 * A short, dismissible suggestion for users without a Kroger store
 * (docs/kroger-integration.md, P1). Once dismissed it stays hidden on this
 * device.
 */
export default function KrogerSetupTip() {
  const userId = useCurrentUserId();
  const [dismissed, setDismissed] = useState(() => isKrogerTipDismissed(userId));
  if (dismissed) return null;

  const handleDismiss = () => {
    dismissKrogerTip(userId);
    setDismissed(true);
  };

  return (
    <aside className="kroger-tip" aria-label="Shop at Kroger">
      <p className="kroger-tip__text">
        Shop at Kroger? <Link to="/preferences#kroger">Set up your store</Link> to see prices and send this list to
        your cart.
      </p>
      <button type="button" className="kroger-tip__dismiss" aria-label="Dismiss Kroger tip" onClick={handleDismiss}>
        ×
      </button>
    </aside>
  );
}

import type { KrogerCartPlan } from "../utils/krogerCart";
import { KROGER_CART_URL } from "../utils/krogerCart";

type Props = {
  plan: KrogerCartPlan;
  /** Whether the Kroger account is connected; null while checking. */
  connected: boolean | null;
  adding: boolean;
  /** Items sent by the last add, or null. */
  added: number | null;
  error: string | null;
  connecting: boolean;
  onAdd: () => void;
  onConnect: () => void;
};

const items = (count: number) => `${count} ${count === 1 ? "item" : "items"}`;

/**
 * Sending the list to the Kroger cart (docs/kroger-integration.md, K5): the
 * unticked items' products and quantities. Checkout happens in Kroger's own
 * app or site, so a successful add links there.
 */
export default function KrogerCartAction({
  plan,
  connected,
  adding,
  added,
  error,
  connecting,
  onAdd,
  onConnect,
}: Props) {
  if (connected === null) return <p className="kroger-cart__status">Checking your Kroger account…</p>;

  if (!connected) {
    return (
      <div className="kroger-cart">
        <p className="kroger-cart__status">Connect your Kroger account to send this list to your cart.</p>
        <button type="button" className="btn btn--primary btn--small" disabled={connecting} onClick={onConnect}>
          {connecting ? "Opening Kroger…" : "Connect Kroger account"}
        </button>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const notes = [
    plan.unavailable > 0 ? `${items(plan.unavailable)} not available right now won't be added.` : null,
    plan.merged > 0
      ? plan.merged === 1
        ? "1 item shares a product with another item, so it's added once."
        : `${plan.merged} items share a product with another item, so they're added once.`
      : null,
  ].filter((note): note is string => note !== null);

  return (
    <div className="kroger-cart">
      <button
        type="button"
        className={`btn btn--small ${added !== null ? "btn--ghost" : "btn--primary"}`}
        disabled={adding || plan.itemCount === 0}
        onClick={onAdd}
      >
        {adding
          ? "Adding…"
          : plan.itemCount === 0
            ? "Nothing to add"
            : added !== null
              ? `Add ${items(plan.itemCount)} again`
              : `Add ${items(plan.itemCount)} to Kroger cart`}
      </button>
      {added !== null ? (
        <p className="message kroger-cart__added" role="status">
          Added {items(added)} to your Kroger cart.{" "}
          <a href={KROGER_CART_URL} target="_blank" rel="noopener noreferrer">
            Open your Kroger cart
          </a>{" "}
          to check out.
        </p>
      ) : null}
      {notes.map((note) => (
        <p key={note} className="kroger-cart__note">
          {note}
        </p>
      ))}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

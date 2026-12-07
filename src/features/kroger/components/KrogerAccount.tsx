import { openExternalPage } from "../../../lib/openExternalPage";
import { useDisconnectKroger, useKrogerConnection, useStartKrogerSignIn } from "../queries";

type Props = {
  /** The page to come back to after signing in on Kroger's site. */
  returnTo: string;
};

/**
 * The user's Kroger account: connect it (sign in on Kroger's site, once) so
 * items can be added to their Kroger cart, or disconnect it.
 */
export default function KrogerAccount({ returnTo }: Props) {
  const { connection, loading, error: statusError } = useKrogerConnection();
  const startSignIn = useStartKrogerSignIn();
  const disconnect = useDisconnectKroger();

  const handleConnect = () =>
    startSignIn.mutate(returnTo, { onSuccess: (url) => openExternalPage(url) });

  const error = startSignIn.error?.message || disconnect.error?.message || statusError;

  return (
    <div className="kroger-account">
      <p className="kroger-account__label">Kroger account</p>
      {loading ? (
        <p className="kroger-account__status">Checking…</p>
      ) : connection?.connected ? (
        <div className="kroger-account__row">
          <p className="kroger-account__status">Connected. Items can be added to your Kroger cart.</p>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            disabled={disconnect.isPending}
            onClick={() => disconnect.mutate()}
          >
            {disconnect.isPending ? "Disconnecting…" : "Disconnect"}
          </button>
        </div>
      ) : (
        <div className="kroger-account__row">
          <p className="kroger-account__status">
            Connect once to send grocery lists to your Kroger cart. You'll sign in on Kroger's site.
          </p>
          <button
            type="button"
            className="btn btn--primary btn--small"
            disabled={startSignIn.isPending || startSignIn.isSuccess}
            onClick={handleConnect}
          >
            {startSignIn.isPending || startSignIn.isSuccess ? "Opening Kroger…" : "Connect Kroger account"}
          </button>
        </div>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

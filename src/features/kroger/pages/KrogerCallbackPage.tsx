import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useConnectKroger } from "../queries";
import { clearPendingSignIn, readPendingSignIn } from "../utils/krogerSignIn";

/**
 * Where Kroger sends the user back after they sign in on Kroger's site
 * (/kroger/callback?code=…&state=…). Checks the state matches the sign-in
 * this tab started, finishes connecting, and returns to where they started.
 */
export default function KrogerCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const connect = useConnectKroger();
  // Read once; the pending sign-in is cleared after it's used.
  const [pending] = useState(readPendingSignIn);
  const code = params.get("code");
  const declined = params.get("error") !== null;
  const stateMatches = pending !== null && params.get("state") === pending.state;
  const canConnect = !declined && code !== null && stateMatches;

  // Kroger's code works once, so send it once, even though React may run
  // this effect twice in development. Arriving here is the "event": there's
  // no click to hang it on.
  const started = useRef(false);
  useEffect(() => {
    if (!canConnect || started.current || !pending) return;
    started.current = true;
    connect.mutate(code, {
      onSuccess: () => {
        clearPendingSignIn();
        navigate(pending.returnTo, { replace: true });
      },
      onError: clearPendingSignIn,
    });
  }, [canConnect, code, connect, navigate, pending]);

  const backTo = pending?.returnTo ?? "/preferences";

  let message: string;
  if (declined) message = "Kroger wasn't connected. You can try again whenever you like.";
  else if (!canConnect) message = "This Kroger sign-in has expired or wasn't started here. Try connecting again.";
  else if (connect.isError) message = connect.error.message || "Couldn't connect your Kroger account. Try again.";
  else message = "Connecting your Kroger account…";

  const finished = !canConnect || connect.isError;

  return (
    <section className="workspace-route">
      <article className="workspace-card kroger-callback">
        <h1>Kroger</h1>
        <p className={finished ? "error" : "message"} role={finished ? "alert" : "status"}>
          {message}
        </p>
        {finished ? (
          <Link className="btn btn--primary" to={backTo} replace>
            Back
          </Link>
        ) : null}
      </article>
    </section>
  );
}

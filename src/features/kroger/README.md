# Kroger Feature

Shopping a grocery list at Kroger-family stores (Kroger, Ralphs, Fred Meyer,
King Soopers, …). The plan, decisions, and remaining steps are in
[docs/kroger-integration.md](../../../docs/kroger-integration.md).

Every Kroger call goes through the `kroger` edge function
(`supabase/functions/kroger`), which holds the Kroger client secret.

- `api.ts`: `searchKrogerStores(zipCode)` (the function's `locations`
  action); `getKrogerSignInUrl`, `connectKroger`, `getKrogerConnection`,
  `disconnectKroger` for the user's Kroger account.
- `queries.ts`: `useKrogerStoreSearch(zipCode)`, run when the user searches.
  Results stay fresh for an hour: stores barely change, and Kroger's daily
  call limit is shared by every user.
- `utils/krogerResponses.ts`: checks the function's JSON before use.
- `components/KrogerStorePicker.tsx`: search by ZIP code and choose a store.
  The Preferences page saves the choice (`preferences` → `kroger`).
- `components/KrogerAccount.tsx`: connect (sign in on Kroger's site) or
  disconnect the user's Kroger account.
- `pages/KrogerCallbackPage.tsx` (`/kroger/callback`): where Kroger sends
  the user back. It accepts the code only if its `state` matches the
  sign-in this tab started (`utils/krogerSignIn.ts`, sessionStorage), sends
  it once, and returns to where the user started.

The Kroger sign-in (refresh token) never reaches the browser: the function
encrypts it and keeps it in the server-only `kroger_connections` table.

The chosen store and pickup/delivery live on the user's `profiles` row and
are read like other preferences (`UserPreferences.kroger`).

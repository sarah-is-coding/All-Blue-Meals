# User Flows

## Public Visitor
1. User lands on `/` (the landing page while signed out).
2. User selects CTA and navigates to `/auth`.

## Authentication
1. User signs in or signs up on `/auth`.
2. On success, user is routed to `/` (their home page).
3. Password reset is initiated from `/auth` and completed via recovery link.

## Authenticated Workspace
1. Signed in, `/` is the home page (today's meals, the next day with meals, and the last day's meals to rate).
2. User can sign out and return to public/auth routes.

Workspace routes (at the site root; signed-out visitors are sent to `/auth`):

| Route | Purpose |
|---|---|
| `/` | Home: today's meals, the next day with meals, and the last day's meals to rate |
| `recipes` | Browse, search, and filter recipes (including by rating) |
| `recipes/new` | Add a recipe by hand |
| `recipes/import` | AI import from pasted notes and/or URLs |
| `recipes/generate` | AI-generate recipe drafts from a request |
| `recipes/:recipeId` | View, edit, rate, delete, or add a recipe to a plan |
| `meal-plans` | Weekly meal planner; copy past weeks or apply saved plans. A slot's "Search recipes" opens a recipe search card above Browse plans: select a recipe, then open it or add it to the slot (back from an opened recipe reopens the card as it was) |
| `saved-meal-plans` | Rename or delete saved plan templates |
| `grocery` | Generate and check off a grocery list from a date range or saved plan; with a Kroger store, match it to Kroger products and send it to the Kroger cart |
| `preferences` | How often you plan (sets the default dates), whether weeks start on Sunday or Monday, and the Kroger store, pickup or delivery, and Kroger account. Opened from the user icon next to Sign out |
| `kroger/callback` | Where Kroger sends the user back after signing in; finishes connecting the account and returns to where they started |

Unknown routes redirect to `/`. Old `/app/...` links (the app used to live under `/app`) redirect to the same page without the prefix.

## Shopping at Kroger
Plan and decisions: [kroger-integration.md](kroger-integration.md).

1. **Set up (once).** On `/preferences`, in the Kroger card: enter a ZIP
   code, choose a store, and pick pickup or delivery. Then **Connect Kroger
   account**: the user signs in on Kroger's site and comes back to
   `/kroger/callback`, then to Preferences, now "Connected". Users without a
   store see a dismissible tip on the grocery page linking here.
2. **Find the list at Kroger.** On `/grocery`, build a list, then **Find at
   Kroger** (it only looks products up; nothing is sent to Kroger).
   Each item shows a product at the store (the user's remembered pick, else
   Kroger's best match that can be bought now), its photo, price for the
   quantity, stock, and "+N options". The bar shows an estimated total of
   the unticked items. **Refresh prices** asks Kroger again.
3. **Fix a match.** Tap "+N options": a row opens under the item that
   scrolls sideways, loads more as it nears the end, and has a search box
   and quantity. Tapping a product picks it; picks and quantities are
   remembered for next time.
4. **Send to the cart.** **Add N items to Kroger cart** sends the unticked
   items (if the Kroger account isn't connected, it offers to connect and
   comes back to `/grocery`). Then **Open your Kroger cart** to check out in
   Kroger's app or site: the app can only add to the cart.

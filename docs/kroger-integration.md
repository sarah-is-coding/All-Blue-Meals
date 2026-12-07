# Kroger integration plan

Status: **Built** (K1–K6, 2026-12-07) on `feature/kroger`; merging to `main` next. See Progress.

## Progress

| Step | Status |
|---|---|
| Before K1 | Done 2026-12-06: Public app registered (Production), both P10 redirect URIs accepted (including `http://localhost`), three secrets set. No call limits or terms on ads, branding, or caching were seen on the app page; still unchecked |
| K6: docs | Done: `docs/user-flows.md` (Shopping at Kroger), AGENTS.md (Kroger agent: shared call limit, server-only sign-ins, nothing stored from Kroger), CLAUDE.md and the feature READMEs along the way |
| K5: add to cart | Done on `feature/kroger`; function deployed 2026-12-07. Decisions: two items with the same product (e.g. "olive oil" and "extra-virgin olive oil" → the same bottle) go once, with the larger quantity, since each quantity was chosen for its own item; products that can't be bought now are left out and counted; the success message links to `https://www.kroger.com/cart` (other chains' sites, e.g. Ralphs, aren't handled yet: the store's chain isn't saved). Kroger rotating refresh tokens is handled (the new one replaces the old); a rejected sign-in is forgotten and the page offers to connect again |
| K4b: remembered picks | Done on `feature/kroger`. Migration applied and function deployed 2026-12-07. Checked: RLS on with the four owner policies; signed out, reading returns nothing and inserting is refused (401); advisors unchanged apart from the new, not-yet-used `ingredient_id` index. A two-user test in SQL couldn't run (the database tool is read-only); the policies are the same owner pattern verified for the other tables in PR 1. Starting a sync loads the user's picks for the list's ingredients (`useStartKrogerSync`); those items are looked up by product id (one call each, like a search) and marked "Your pick"; a pick the store no longer has falls back to the name search ("Your usual pick isn't at this store"). Picking or changing a quantity saves it (`useSaveKrogerPick`); changing the quantity of Kroger's suggestion saves that product as the pick. No call savings: a lookup by id costs the same as a search |
| K4a: options row | Done on `feature/kroger`; function deployed 2026-12-07. Sync asks Kroger for 10 products per item (still one call each); scrolling loads 20 at a time and stops at about 50, ending with "Not here? Search above"; counts over 49 read "50+ options" (Kroger's are loose: "+476" for garlic). Picks last for the open list (`useKrogerShopping`); remembering them is K4b |
| Stock and fuller matches | Done 2026-12-07, function deployed. See D5 |
| K3: Sync with Kroger | Done on `feature/kroger`; function deployed 2026-12-07. The `kroger_product_picks` table moved to K4: nothing is remembered until a user picks a product in the options row, and grocery items first need their ingredient id (they only carry the name today) |
| K2: connect a Kroger account | Done on `feature/kroger`. Migration applied and function deployed 2026-12-07. Checked: `anon` and `authenticated` have no privileges on `kroger_connections` and the Data API refuses the browser key (401); `service_role` keeps access; advisors unchanged. Confirmed by hand 2026-12-07: a real Kroger account connected from localhost. PKCE not used: the code is exchanged on the server with the client secret, and `state` guards the callback (Kroger's PKCE support is unverified) |
| K1: store picker | Done on `feature/kroger`. Migration applied to production and `kroger` function deployed 2026-12-06; advisors unchanged (no new items) |

## Summary

Users who set up a Kroger store can match their grocery list to Kroger
products (with Kroger's prices), then send the unticked items to their
Kroger cart. Checkout still happens in the Kroger app or on kroger.com: the
Public API can add to a cart but can't read it, remove items, or place an
order.

Everything that talks to Kroger goes through one Supabase Edge Function,
`kroger`, so the Kroger client secret and users' Kroger sign-ins never reach
the browser.

```
GroceryPage / PreferencesPage
  → features/kroger/queries.ts → features/kroger/api.ts
  → supabase.functions.invoke("kroger") → api.kroger.com
```

## Kroger's Public API (what we use)

| API | Used for | Grant | Scope |
|---|---|---|---|
| Locations | Picking a store by zip code | Client credentials | none |
| Products | Matching list items; prices at the chosen store | Client credentials | `product.compact` |
| Cart | `PUT /v1/cart/add` for the unticked items | Authorization code (user signs in to Kroger) | `cart.basic:write` |
| Identity | Not used | | |

Kroger's own pages render with JavaScript and couldn't be read during
planning, so the details marked **(verify)** below come from Kroger search
snippets and third-party clients. Check each one against the developer
dashboard in PR K1 and update this file.

- Daily call limits are **per app, shared by all users**: about 10,000 for
  Products, 1,600 per Locations endpoint, 5,000 for Cart **(verify)**.
- Access tokens last 30 minutes. Refresh tokens are only issued with the
  authorization code grant; their lifetime and whether they rotate on use
  isn't documented where we could see it **(verify)**.
- Kroger's test (certification) environment has no customer accounts, so
  connecting and adding to a cart can only be tested in production with a
  real Kroger login.

## Decisions (settled 2026-12-06)

| # | Decision |
|---|---|
| P1 | **Kroger only shows for users who set it up.** Users without a store see a short, dismissible tip on the grocery page ("Shop at Kroger? Set up your store →") linking to `/preferences#kroger`. Dismissing it hides it on that device (`localStorage`, keyed by user id). |
| P2 | **Users stay signed in to Kroger.** One sign-in, then sending just works. Preferences has a Disconnect button. If Kroger rejects the stored sign-in, the app says so and asks the user to connect again. |
| P3 | **The top match is pre-picked**, shown with its price and "+N options". Tapping "+N options" toggles open a row under the item that **scrolls sideways** through the other products (cards with a small photo, name, size, price), loading more as the user nears the end. A search box in that row finds other products. Tapping a card picks it. (Changed 2026-12-07 from a bottom sheet listing options vertically, which took too much space.) |
| P4 | **Quantity defaults to 1**, with − / + in the open options row. The card's price is for the quantity ("$9.00", with "2 × $4.50" below), and so is the estimated total. The chosen product and quantity are remembered per ingredient, so they're used automatically next time. |
| P5 | **Pickup or delivery is a user preference** (default pickup), set next to the store. |
| P6 | **Prices and an estimated total come only from Kroger** (the Products API for the chosen store). Sale price is shown when there is one. Items without a Kroger price are left out of the total, which says "plus N items without a price". Labelled "Estimated". |
| P7 | **Every unticked item is sent.** Ticked items are left out of the cart, stay visible (greyed) with their match, and the button count follows the ticks. No "skip" control in the options row: ticking is how to skip. |
| P8 | **Two buttons: "Find at Kroger" and "Add to Kroger cart".** Find matches the list and loads prices; nothing is searched until it's tapped. (Renamed 2026-12-07 from "Sync with Kroger" / "Refresh sync", which sounded like it sent the list to Kroger; once found, the button reads "Refresh prices". The code still calls this step "sync".) Add to cart sends the unticked, matched items. Changing the list (building a new one) clears the sync. |
| P9 | **Product picking happens on the grocery page**, inline under the item (P3), not on a separate page. The list isn't saved, so a separate page would have to carry it and could lose it on Back. |
| P11 | **Product photos on each item's card and in the options row.** (Changed 2026-12-07: first planned for the options row only; the owner wanted them on the cards too.) Kroger's image URLs are shown directly with `loading="lazy"` and a fixed size, so a long list only downloads the photos scrolled into view and nothing jumps; they're never stored, so the text-first storage rule holds. Kroger's terms on displaying images are still unchecked. |
| P10 | **Redirect URLs:** `https://www.allbluemeals.com/kroger/callback` and `http://localhost:5173/kroger/callback`. The bare `allbluemeals.com` redirects to www (see D3 in [the evaluation plan](../principles/evaluations/2026-11-24-plan.md)), so www is the address the browser is on. |

### D1: Storing Kroger sign-ins: a locked table, encrypted tokens

Researched 2026-12-06. Sources at the end.

**The problem.** P2 means storing each user's Kroger refresh token. Anyone
holding it can add to that user's Kroger cart, so the browser must never be
able to read it, not even the user's own row: it would then sit in browser
memory and devtools for any XSS to take. Only the `kroger` function may read
or write it. AGENTS.md says every `user_id` table gets owner policies
(`user_id = (select auth.uid())`), which would let the user read their own
token. So this table is an exception, and needs a new rule.

**Options considered.**

1. *Owner policies, like every other table.* Rejected: the user (and any
   script running in their browser) could read the token.
2. *Supabase Vault.* Encrypts with a key Supabase keeps outside the
   database, which is good, but its docs and examples are about a handful of
   project secrets, not one row per user. Reading it from a function needs a
   `security definer` SQL wrapper around `vault.decrypted_secrets`, and
   there are community reports of permission errors doing that from Edge
   Functions. More moving parts for little gain.
3. *A table in a non-exposed `private` schema.* Supabase's "Hardening the
   Data API" guide recommends this for internal tables. But supabase-js only
   reaches exposed schemas, so the function would need a direct Postgres
   connection (another dependency and connection handling). Kept as the
   fallback if option 4 ever proves leaky.
4. *A `public` table that browsers can't reach at all, with the tokens
   encrypted by the function.* **Chosen.**

**What option 4 means, layer by layer:**

- **Grants:** `revoke all on public.kroger_connections from anon,
  authenticated;`. The hardening guide: "A table isn't reachable through the
  Data API unless you have granted a role privileges on it", and to "leave
  out `service_role` to keep server-side access with a secret key."
- **RLS on, with explicit deny policies:** one per operation, `to
  authenticated`, `using (false)` / `with check (false)`. Supabase's linter
  (0008) treats RLS-without-policies as intentional lock-down but
  "recommend[s] making that intent explicit with a rejection policy". This
  also keeps the project's "one policy per operation, to authenticated"
  rule.
- **Only the function touches it**, with the project's secret key (which
  "bypass[es] Row Level Security"). Use the new `sb_secret_…` key, not the
  legacy `service_role` key, which Supabase deprecates in early 2027. Every
  query in the function filters by the caller's user id, taken from their
  verified token, never from the request body.
- **Tokens are encrypted** with AES-256-GCM (Web Crypto in Deno), using a
  key in the function secret `KROGER_TOKEN_KEY`, with a random IV per write.
  A leaked backup or a mistaken grant then exposes only ciphertext. Rotating
  the key = set a new one and ask users to reconnect.
- The row holds only what's needed: `user_id` (primary key, references
  `auth.users` on delete cascade), `refresh_token_encrypted`,
  `connected_at`, `updated_at`. No access tokens (they last 30 minutes, so
  the function refreshes when sending), no Kroger profile data.

**Principle change (lands in PR K2 with the table).** Add to
`principles/supabase-postgres.md` §1:

> - **Server-only tables** hold data that the user's own browser must not
>   read either (third-party refresh tokens). They revoke all grants from
>   `anon` and `authenticated`, enable RLS with one deny policy per
>   operation (`to authenticated using (false)` / `with check (false)`),
>   and are read and written only by an Edge Function using the secret key,
>   which filters every query by the caller's verified user id. Store
>   secrets in them encrypted, with the key in a function secret. Today:
>   `kroger_connections`.

And in AGENTS.md → Table ownership patterns, a new bullet:

> - Server-only table: `kroger_connections` (Kroger sign-in per user).
>   No client access at all; only the `kroger` Edge Function uses it (see
>   `principles/supabase-postgres.md` §1, "Server-only tables").

### D2: Where the rest of the data lives

- **Store and pickup/delivery:** new `profiles` columns
  `kroger_location_id text` (Kroger store ids are 8 characters; `CHECK
  (char_length <= 20)`), `kroger_store_name text` (`<= 120`, so the grocery
  page can show "Kroger · Main St" without a call), and
  `kroger_fulfillment text not null default 'pickup' check (… in ('pickup',
  'delivery'))`. Existing owner policies already cover them.
  Part of `UserPreferences` (`kroger: { store, fulfillment }`). The
  Preferences page reads and saves them through the preferences feature.
  Other features read them through a `useKrogerSettings()` hook in
  `src/lib/preferences`, as CLAUDE.md requires for a new kind of preference;
  it's added in K3, with its first user (the grocery page).
- **Remembered picks (P4):** new table `kroger_product_picks`, one row per
  user and ingredient: `user_id`, `ingredient_id` (primary key together,
  which also indexes `user_id`), `product_id`, `upc`, `description`
  (`<= 200`), `size` (`<= 60`), `quantity int not null default 1 check
  (between 1 and 99)`, `updated_at`. Owner policies, four of them, as for
  every user table; index on `ingredient_id` for the foreign key. Prices are
  **not** stored: they change, and P6 says they come from Kroger.
- **Search results** are cached only in TanStack Query for the session,
  never in the database.

### D3: Code layout

- New feature `src/features/kroger/` (`types.ts`, `api.ts`, `queries.ts`,
  `components/`, `utils/`, `README.md`). Its components take plain props
  (item name, ingredient id, amount), so it imports no other feature.
- `featureDependencies`: `grocery → kroger` (sync bar, matched rows, options row)
  and `preferences → kroger` (the Kroger settings section). No cycle:
  `kroger` imports nothing.
- `/kroger/callback` is a small route page in `features/kroger/pages/`. It
  checks `state`, sends the code to the function, then goes back to where
  the user started (`returnTo`: Preferences or the grocery page).
- Edge Function `supabase/functions/kroger/`: a thin `index.ts` that routes
  by an `action` field (`locations`, `products`, `connect`, `status`,
  `disconnect`, `cart-add`) to focused modules. Move `cors.ts` from
  `import-recipes` to `supabase/functions/_shared/` so both use it.
  `verify_jwt` stays on: every caller is a signed-in user.
- Secrets: `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET`, `KROGER_TOKEN_KEY`,
  `KROGER_REDIRECT_URIS` (the allowed P10 URLs; the function rejects any
  other `redirect_uri`).

### D4: Staying inside the shared call limit

The Products limit is shared by every user of the app, so:

- Nothing is searched until the user taps Sync (P8).
- Remembered picks aren't searched again; their prices are loaded by
  product id. If the Products API accepts several ids in one request
  (`filter.productId`, **verify**), load them in one call; otherwise one
  call each.
- One search per unmatched item, `filter.limit=5` with the store id. "+N
  options" uses the result count Kroger returns.
- A sync handles at most 60 items. Results are cached for the session
  (`staleTime` 30 minutes), so re-opening the page doesn't search again.
- The function caches its app-level token in memory until it expires.
- If Kroger answers 429, show "Kroger is busy, try again later" and log it.
  If this ever happens in practice, add a per-user daily cap (a small
  counter table), not before.

### D5: Out-of-stock products and names that find nothing (measured)

A real sync on 2026-12-07 (39 items, Kroger - W Broad) answered two
questions the docs couldn't:

- **Kroger's search includes out-of-stock products.** Of the 166 products
  returned, 123 were HIGH stock, 11 LOW, **24 TEMPORARILY_OUT_OF_STOCK**, and
  8 had no level; 156 could be picked up (Kroger's `curbside`) or delivered.
  The `instore` flag was false for all, so it's ignored. Decision: the
  item's product is Kroger's best match that can be bought now (in stock,
  and available for the user's pickup/delivery choice), falling back to the
  best match; low stock and unavailable products are labelled; unavailable
  ones are left out of the total and counted ("1 not available right now").
  Switching can change the kind of product (fresh Thai basil out of stock →
  dried basil), so the card says "Top match out of stock: showing next best" (decided
  2026-12-07: switch and say so, rather than show the out-of-stock one).
- **Long, specific names find nothing** ("flat-leaf parsley", "oyster
  mushrooms", "refrigerated three cheese tortellini"). Decision: when a name
  finds nothing, try it with its last word singular ("oyster mushroom"),
  then its last two words, then its last word (at most three more calls;
  "-us", "-ss", "-is" words aren't made singular); the item says which term
  found it ("Searched “parsley”"). The singular came after "mushrooms" alone
  matched baby bellas.
  Wrong matches ("parmesan rind" → a panko coating mix) are fixed by hand in
  K4's options row.

## Steps

One branch, `feature/kroger`, with each step below a commit (or a short
branch merged into it) with lint, build, and tests green. Merge to `main`
after K2 (setup works on its own) and after K5. Sizes as in the evaluation
plan: **S** under a day, **M** one to two days, **L** a few days.

### Before K1 (owner, not code)

- Register a **Public** app at developer.kroger.com with the P10 redirect
  URLs and the `product.compact` and `cart.basic:write` scopes.
- Set the secrets: `supabase secrets set KROGER_CLIENT_ID=…
  KROGER_CLIENT_SECRET=… KROGER_TOKEN_KEY=$(openssl rand -base64 32)`.
- Read Kroger's API terms for: use in an app that shows ads, how the Kroger
  name may appear in the UI, and caching product data. Note the answers
  here; change P6/D4 if caching is restricted.
- Fill in the **(verify)** items above from the dashboard.

### K1: Function foundation and store picker (M)

1. Move `cors.ts` to `_shared/`, update `import-recipes`' imports.
2. `kroger` function: auth check, request validation, app token (client
   credentials, cached), `locations` action (by zip, 5-digit check, top 10).
   Friendly errors; log status codes only.
3. Migration: the D2 `profiles` columns. `npm run db:types`.
4. `UserPreferences.kroger` (store and fulfillment), saved by
   `saveKrogerSettings` / `useSaveKrogerSettings` in the preferences feature.
5. Preferences page: a "Kroger" section (`id="kroger"`): zip search, pick a
   store, pickup/delivery, remove store. Each change saves straight away.
6. Tests: function modules (validation, location mapping) under Vitest like
   `import-recipes`; `kroger/api.ts` and `queries.ts`; the settings section
   (search → pick → saved; remove).

### K2: Connect a Kroger account (M)

1. Migration: `kroger_connections` per D1 (revokes, RLS, four deny
   policies). Apply locally first and check that `authenticated` and `anon`
   get a permission error for select, insert, update, and delete.
2. Function: AES-GCM helpers; `connect` (exchange code, store encrypted
   refresh token), `status` (connected or not, nothing else), `disconnect`
   (delete the row).
3. App: "Connect Kroger account" in the Kroger section. It saves a random
   `state` (and the PKCE verifier, if Kroger supports PKCE, **verify**) and
   `returnTo` in `sessionStorage`, then redirects to Kroger. The
   `/kroger/callback` page checks `state`, calls `connect`, and returns.
   Connected state and Disconnect in Preferences.
4. Principle and AGENTS.md changes from D1, in the same commit.
5. Re-run Supabase advisors: no new items (the deny policies keep lint
   0008 quiet).
6. Tests: encryption round trip and tamper detection; `state` mismatch is
   rejected; callback page happy path and error; connect/disconnect UI.
7. Manual: connect with a real Kroger account in production, disconnect,
   reconnect.

### K3: Sync with Kroger (L)

1. (Moved to K4: the `kroger_product_picks` migration.)
2. Function: `products` action: for each item, a remembered pick (load by
   id) or a search (top 5); returns matches, prices (regular and sale), and
   option counts. Caps per D4.
3. Grocery page:
   - Setup tip when no store (P1), dismissible.
   - With a store: the store's name and a **Find at Kroger** (first called
     "Sync with Kroger", see P8)
     button above the list.
   - After sync, each item shows its product, price, and "+N options", or
     "No match · choose".
   - Estimated total at the bottom (P6).
   - Building a new list clears the sync.
4. Tests: sync maps results onto items; remembered picks skip search; total
   with and without prices; tip shows/hides/dismisses; ticked items left out
   of the total.

### K4: Choose a product (M)

0. Migration: `kroger_product_picks` per D2. Grocery items carry their
   catalog `ingredientId` (the merge already groups by it), so a pick can be
   remembered per ingredient; K3's sync then loads remembered picks instead
   of searching for them.
1. Function: `products` also returns each product's photo (the front
   view's smallest sharp size, from Kroger's `images`; only
   `https://www.kroger.com/` URLs). A new `product-options` action pages
   through one item's matches (`filter.start`, 10 at a time) or searches a
   term the user typed.
2. Options row (`kroger-options`), toggled by the "+N options" chip (a
   button with `aria-expanded`): a horizontal, scroll-snapping row of
   product cards (photo, name clamped to two lines, size, price; the picked
   one marked). The first cards are the sync's matches; when the user
   scrolls near the end (an IntersectionObserver on the last card), the next
   page loads (`useInfiniteQuery`), until Kroger has no more. Photos use
   `loading="lazy"` with a fixed size, so nothing jumps. A search box above
   the row (debounced, `useDebouncedValue`) replaces the row with results;
   "No match at Kroger" items open straight to it. Quantity − / + sits under
   the row.
3. Tapping a card picks it: saves the pick (upsert into
   `kroger_product_picks`, with the quantity), updates the item's card and
   the estimated total (price × quantity). Keyboard: the row is a list of
   buttons, arrow keys scroll it, Escape closes it.
4. Tests: the full journey (open → scroll loads more → pick → quantity →
   card and total updated → pick remembered on the next sync), search, a
   "no match" item, and closing.

### K5: Add to Kroger cart (M)

1. Function: `cart-add`: refresh the access token from the stored refresh
   token (store the new one if Kroger rotates it), `PUT /v1/cart/add` with
   UPC, quantity, and the user's fulfillment. If the refresh is rejected,
   delete the row and return `not_connected`.
2. App: **Add N items to Kroger cart** button, counting unticked matched
   items (P7), disabled with "Nothing to send" when it's zero. If not
   connected, connect first. The grocery list and its ticks are already
   kept on the device (`grocery/utils/groceryViewState.ts`), so they're
   still there on return; keep the sync's product picks with them. On
   success: "Added N items to your Kroger cart" with a link to the Kroger
   cart.
3. Tests: only unticked items are sent; the not-connected path restores the
   list and ticks; error messages.
4. Manual: send a real list in production; check the cart in the Kroger
   app; tick some items and confirm they're not added.

### K6: Docs

CLAUDE.md (query modules, feature boundaries), AGENTS.md (a "Kroger agent"
note: shared call limit, server-only tokens), `docs/user-flows.md`, the
feature READMEs, and this file's status.

## Risks

- **Kroger terms** may restrict ads, branding, or caching. Checked before
  K1.
- **Shared call limit**: a popular day could exhaust Products calls for
  everyone. D4 keeps usage low; watch the function logs for 429s.
- **Matching quality**: a name search can pick the wrong product ("butter"
  → butter cookies). P3/P4 make fixing it one tap and remembered, which
  matters more than perfect first matches.
- **Undocumented token behaviour** (refresh lifetime, rotation): handled by
  falling back to "connect again".

## Sources

- [Kroger: Cart API (public)](https://developer.kroger.com/reference/api/cart-api-public)
- [Kroger: Customer authorization](https://developer.kroger.com/documentation/public/security/customer)
- [Kroger: API basics](https://developer.kroger.com/documentation/public/getting-started/apis)
- [kroger-api Python client (rate-limit table)](https://github.com/CupOfOwls/kroger-api)
- [Supabase: Hardening the Data API](https://supabase.com/docs/guides/database/hardening-data-api)
- [Supabase linter 0008: RLS enabled, no policy](https://supabase.github.io/splinter/0008_rls_enabled_no_policy)
- [Supabase: Vault](https://supabase.com/docs/guides/database/vault)
- [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys)
- [Answer Overflow: storing OAuth tokens in Supabase (community thread)](https://www.answeroverflow.com/m/1445436902990811278)

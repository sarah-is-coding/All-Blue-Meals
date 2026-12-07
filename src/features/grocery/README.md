# Grocery Feature

Generate a grocery checklist from calendar dates or a saved meal plan. The
built list, its checkmarks, and the picked dates or plan are kept on the device
(localStorage, per user), so leaving the page or reloading shows them as they
were left. Checkmarks reset when you build another list.

- `api.ts`: builds the list items from the meals in a date range or a saved
  plan (merge rules in AGENTS.md).
- `queries.ts`: `useGroceryList`, an on-demand query that runs when the user
  taps Build, plus the list's ticks. Every build reads the meals fresh,
  because meals change on pages that don't know about grocery lists. A built
  list never refetches on its own (`staleTime: Infinity`), so returning to
  the browser tab can't rebuild it and lose the ticks.
- `utils/groceryViewState.ts`: reads and writes the list and the picker in
  localStorage, checking every stored value before use. Cleared on sign-out by
  `src/app/useSessionCache.ts`.

With a Kroger store set up, the page can sync the built list with Kroger
(prices and an estimated total); without one it shows a short tip. That UI is
the kroger feature's (`grocery` → `kroger`); the list card only offers slots
for it (`toolbar`, `renderItemExtra`).

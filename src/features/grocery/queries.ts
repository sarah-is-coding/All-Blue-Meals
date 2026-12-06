import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUserId } from "../../lib/auth/sessionContext";
import { buildGroceryItemsForRange, buildGroceryItemsForSavedPlan } from "./api";
import type { GroceryItemDraft, GrocerySource } from "./types";
import { clearGroceryList, loadGroceryList, saveGroceryList } from "./utils/groceryViewState";

// The only module in grocery that talks to TanStack Query (see "Data
// loading" in CLAUDE.md).

/** Identifies a list by what it's built from (the label isn't part of it). */
const sourceKey = (source: GrocerySource) =>
  source.kind === "range"
    ? (["range", source.startIso, source.endIso] as const)
    : (["saved_plan", source.planId] as const);

const sameSource = (a: GrocerySource, b: GrocerySource) =>
  JSON.stringify(sourceKey(a)) === JSON.stringify(sourceKey(b));

export const groceryKeys = {
  all: ["grocery"] as const,
  user: (userId: string) => [...groceryKeys.all, userId] as const,
  list: (userId: string, source: GrocerySource) =>
    [...groceryKeys.user(userId), "list", ...sourceKey(source)] as const,
};

const NO_ITEMS: GroceryItemDraft[] = [];
const NO_TICKS: ReadonlySet<number> = new Set();

/** Ticks belong to one build (by its time), so a new build starts with none. */
type Ticks = { builtAt: number; indices: ReadonlySet<number> };

/**
 * A grocery list built when the user asks for one (an on-demand query), and
 * its ticks.
 *
 * Every build reads the meals and recipes fresh: they change on other pages,
 * which don't know about grocery lists. While a list builds, none is shown,
 * so each new list starts with nothing ticked.
 *
 * The built list and its ticks are kept on this device (see
 * utils/groceryViewState.ts), so leaving the page and coming back, or
 * reloading it, shows the same list as it was left.
 */
export function useGroceryList() {
  const userId = useCurrentUserId();
  const queryClient = useQueryClient();
  // The list left on this device, used once to show it again on arrival.
  // Building drops it, so a later build of the same dates is always fresh.
  // Keeping a copy of built data is the "editable draft" case in
  // principles/tanstack-query.md §1: it's the user's checklist, ticked off
  // as they shop, not a cache of what's in the database now.
  const [restored, setRestored] = useState(() => (userId ? loadGroceryList(userId) : null));
  const [source, setSource] = useState<GrocerySource | null>(restored?.source ?? null);
  const [ticks, setTicks] = useState<Ticks>(() => ({
    builtAt: restored?.builtAt ?? 0,
    indices: new Set(restored?.checked),
  }));

  const enabled = userId !== null && source !== null;
  const showRestored = restored !== null && source !== null && sameSource(restored.source, source);
  const query = useQuery({
    queryKey: source ? groceryKeys.list(userId ?? "", source) : groceryKeys.user(userId ?? ""),
    queryFn: () => {
      if (!source) return NO_ITEMS;
      return source.kind === "range"
        ? buildGroceryItemsForRange(source.startIso, source.endIso)
        : buildGroceryItemsForSavedPlan(source.planId);
    },
    enabled,
    // A built list is a snapshot the user ticks off; it changes only when
    // they build again (build() fetches fresh). Never refetch on its own: a
    // refetch when the window regains focus would rebuild it and lose the
    // ticks, e.g. after switching apps in the store.
    staleTime: Infinity,
    initialData: showRestored ? restored.items : undefined,
    initialDataUpdatedAt: showRestored ? restored.builtAt : undefined,
  });
  const building = enabled && query.isFetching;
  const items = enabled && !building && query.isSuccess ? query.data : null;
  const builtAt = query.dataUpdatedAt;
  const checked = ticks.builtAt === builtAt ? ticks.indices : NO_TICKS;

  // Keep the list on this device (localStorage, outside React) whenever it or
  // its ticks change, and forget it when the list is cleared.
  useEffect(() => {
    if (!userId) return;
    if (source === null) clearGroceryList();
    else if (items) saveGroceryList(userId, { source, items, builtAt, checked: [...checked] });
  }, [userId, source, items, builtAt, checked]);

  return {
    /** What the current (or building) list is from, or null when none. */
    source,
    /** The built list, or null while none has been asked for or it's building. */
    items,
    building,
    error: enabled && !building && query.error ? query.error.message || "Failed to generate grocery list." : null,
    /** When the shown list was built (ms since 1970). */
    builtAt,
    /** The ticked items, by index in `items`. */
    checked,
    toggle(index: number, isChecked: boolean) {
      setTicks((previous) => {
        const next = new Set(previous.builtAt === builtAt ? previous.indices : NO_TICKS);
        if (isChecked) next.add(index);
        else next.delete(index);
        return { builtAt, indices: next };
      });
    },
    build(next: GrocerySource) {
      setRestored(null);
      setTicks({ builtAt: 0, indices: NO_TICKS });
      if (source !== null && sameSource(source, next)) {
        void query.refetch();
        return;
      }
      // A list built earlier for these dates may still be cached; drop it so
      // this build reads the meals fresh.
      if (userId) queryClient.removeQueries({ queryKey: groceryKeys.list(userId, next), exact: true });
      setSource(next);
    },
    /** Drop the list (its dates or plan changed). */
    clear() {
      setRestored(null);
      setSource(null);
    },
  };
}

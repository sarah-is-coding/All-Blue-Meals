import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUserId } from "../../lib/auth/sessionContext";
import type { KrogerFulfillment } from "../../lib/preferences/types";
import {
  addToKrogerCart,
  connectKroger,
  disconnectKroger,
  getKrogerConnection,
  getKrogerProductOptions,
  getKrogerSignInUrl,
  listKrogerPicks,
  matchKrogerProducts,
  saveKrogerPick,
  searchKrogerStores,
} from "./api";
import type { KrogerConnection, KrogerMatch, KrogerProduct } from "./types";
import { createSignInState, krogerCallbackUrl, savePendingSignIn } from "./utils/krogerSignIn";

// The only module in kroger that talks to TanStack Query (see "Data loading"
// in CLAUDE.md).

export const krogerKeys = {
  all: ["kroger"] as const,
  user: (userId: string) => [...krogerKeys.all, userId] as const,
  stores: (userId: string, zipCode: string) => [...krogerKeys.user(userId), "stores", zipCode] as const,
  connection: (userId: string) => [...krogerKeys.user(userId), "connection"] as const,
  /** By store and each item's term and remembered product ("" for none). */
  products: (userId: string, locationId: string, items: readonly string[]) =>
    [...krogerKeys.user(userId), "products", locationId, ...items] as const,
  options: (userId: string, locationId: string, term: string) =>
    [...krogerKeys.user(userId), "options", locationId, term] as const,
};

/** Stores barely change, and every search counts against Kroger's daily call
 *  limit, which all users share (docs/kroger-integration.md, D4). */
const STORES_STALE_MS = 60 * 60 * 1000;

/** Stores near a ZIP code, searched once the user asks (zipCode not null). */
export function useKrogerStoreSearch(zipCode: string | null) {
  const userId = useCurrentUserId();
  const enabled = userId !== null && zipCode !== null;
  const query = useQuery({
    queryKey: krogerKeys.stores(userId ?? "", zipCode ?? ""),
    queryFn: () => searchKrogerStores(zipCode ?? ""),
    enabled,
    staleTime: STORES_STALE_MS,
  });
  return {
    stores: enabled && query.isSuccess ? query.data : null,
    searching: enabled && query.isFetching,
    error: enabled && query.error ? query.error.message || "Couldn't find Kroger stores. Try again." : null,
  };
}

/** Whether the user's Kroger account is connected. Asked only where it's
 *  shown (`enabled`), since it's a call to the kroger function. */
export function useKrogerConnection({ enabled = true }: { enabled?: boolean } = {}) {
  const userId = useCurrentUserId();
  const query = useQuery({
    queryKey: krogerKeys.connection(userId ?? ""),
    queryFn: getKrogerConnection,
    enabled: enabled && userId !== null,
  });
  return {
    connection: query.data ?? null,
    loading: query.isPending && query.fetchStatus !== "idle",
    error: query.error ? query.error.message || "Couldn't check your Kroger account." : null,
  };
}

/** Starts signing in to Kroger: remembers a random state and where to come
 *  back to, then resolves with Kroger's sign-in page for the caller to open. */
export function useStartKrogerSignIn() {
  return useMutation({
    mutationFn: async (returnTo: string) => {
      const state = createSignInState();
      const url = await getKrogerSignInUrl(krogerCallbackUrl(), state);
      savePendingSignIn({ state, returnTo });
      return url;
    },
  });
}

/** Writes a confirmed connection state into the cache. */
function useSetConnection() {
  const client = useQueryClient();
  const userId = useCurrentUserId();
  return async (connection: KrogerConnection) => {
    if (!userId) return;
    const queryKey = krogerKeys.connection(userId);
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, connection);
  };
}

/** Finishes signing in with the code Kroger sent back to the callback page. */
export function useConnectKroger() {
  const setConnection = useSetConnection();
  return useMutation({
    mutationFn: (code: string) => connectKroger(code, krogerCallbackUrl()),
    onSuccess: setConnection,
  });
}

export function useDisconnectKroger() {
  const setConnection = useSetConnection();
  return useMutation({
    mutationFn: disconnectKroger,
    onSuccess: setConnection,
  });
}

/** Product matches stay fresh for half an hour: prices don't change by the
 *  minute, and every search counts against Kroger's shared daily limit
 *  (docs/kroger-integration.md, D4). */
const PRODUCTS_STALE_MS = 30 * 60 * 1000;

/** The most items one sync matches (the kroger function's limit). */
export const MAX_SYNC_ITEMS = 60;

/** An item to match: its name, and the product the user picked for it
 *  before, if any (looked up directly instead of searched). */
export type KrogerSyncItem = { term: string; productId?: string };

/**
 * Matches grocery items to products at the store, once the user taps Sync
 * (`enabled`). Matches come back in the same order as `items`; only the
 * first MAX_SYNC_ITEMS are matched.
 */
export function useKrogerProductMatches(
  locationId: string | null,
  items: readonly KrogerSyncItem[],
  enabled: boolean
) {
  const userId = useCurrentUserId();
  const synced = items.slice(0, MAX_SYNC_ITEMS);
  const active = enabled && userId !== null && locationId !== null && synced.length > 0;
  const query = useQuery({
    queryKey: krogerKeys.products(
      userId ?? "",
      locationId ?? "",
      synced.map((item) => `${item.term}|${item.productId ?? ""}`)
    ),
    queryFn: async () => {
      const byKey = await matchKrogerProducts(
        locationId ?? "",
        synced.map((item, index) => ({ key: String(index), ...item }))
      );
      return synced.map((_, index) => byKey[String(index)] ?? { options: [], total: 0 });
    },
    enabled: active,
    staleTime: PRODUCTS_STALE_MS,
  });
  return {
    /** Matches by item index, or null until synced. */
    matches: active && query.isSuccess ? query.data : null,
    syncing: active && query.isFetching,
    error: active && query.error ? query.error.message || "Couldn't match your list at Kroger. Try again." : null,
    /** True when the list is longer than one sync can match. */
    truncated: items.length > MAX_SYNC_ITEMS,
    /** Asks Kroger again (after an error, or to refresh prices), even if
     *  the matches are still fresh in the cache. */
    refresh: () => void query.refetch(),
  };
}

/** Pages after the first load this many products (the function's page size). */
const OPTIONS_PAGE_SIZE = 20;
/**
 * The options row stops loading after about this many products. Kroger's
 * match counts are loose ("+476" for garlic), relevance falls off fast
 * (garlic salt, garlic bread), and its fuzzy search can reorder between
 * pages; past this, searching is the better tool.
 */
export const MAX_OPTIONS_LOADED = 50;

/**
 * A term's products at the store, a page at a time, for the options row:
 * `loadMore` fetches the next page (the row calls it as the user scrolls
 * near the end). When `firstPage` is given (the sync's matches for the
 * item), it's used as page one instead of asking Kroger again.
 */
export function useKrogerProductOptions({
  locationId,
  term,
  firstPage,
  enabled,
}: {
  locationId: string | null;
  term: string;
  firstPage?: KrogerMatch;
  enabled: boolean;
}) {
  const userId = useCurrentUserId();
  const trimmed = term.trim();
  const active = enabled && userId !== null && locationId !== null && trimmed.length >= 3;
  const firstPageSize = firstPage ? firstPage.options.length : OPTIONS_PAGE_SIZE;
  const query = useInfiniteQuery({
    queryKey: krogerKeys.options(userId ?? "", locationId ?? "", trimmed),
    queryFn: ({ pageParam }) => getKrogerProductOptions(locationId ?? "", trimmed, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _pages, lastStart) => {
      const next = lastStart + (lastStart === 0 ? firstPageSize : OPTIONS_PAGE_SIZE);
      return lastPage.options.length > 0 && next < lastPage.total && next < MAX_OPTIONS_LOADED ? next : undefined;
    },
    initialData: firstPage ? { pages: [firstPage], pageParams: [0] } : undefined,
    enabled: active,
    staleTime: PRODUCTS_STALE_MS,
  });

  // Pages can overlap (Kroger's fuzzy search reorders between requests), so
  // each product shows once.
  const seen = new Set<string>();
  const products: KrogerProduct[] = [];
  for (const page of query.data?.pages ?? []) {
    for (const product of page.options) {
      if (seen.has(product.productId)) continue;
      seen.add(product.productId);
      products.push(product);
    }
  }

  const total = query.data?.pages[query.data.pages.length - 1]?.total ?? 0;
  return {
    products: active ? products : [],
    /** Kroger has more than the row loaded, but the row has stopped. */
    stoppedEarly: active && !query.hasNextPage && total > products.length,
    loading: active && query.isPending,
    loadingMore: active && query.isFetchingNextPage,
    hasMore: active && query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
    error: active && query.error ? query.error.message || "Couldn't load more Kroger products." : null,
  };
}

/**
 * Starting a sync: loads the user's remembered picks for the list's
 * ingredients, which the sync then sends along (each looked up directly).
 * A mutation because it's the first half of an action the user started
 * (tapping Sync), and its result is a snapshot for that one sync: picks
 * saved while the list is open apply on the page straight away, so the
 * sync doesn't refetch Kroger for them.
 */
export function useStartKrogerSync() {
  const userId = useCurrentUserId();
  return useMutation({
    mutationFn: (ingredientIds: readonly string[]) => {
      if (!userId) throw new Error("Sign in to use Kroger.");
      return listKrogerPicks(userId, ingredientIds);
    },
  });
}

/** Remembering a picked product (and how many) for an ingredient. Nothing
 *  cached changes: the page already shows the pick, and the next sync
 *  loads picks fresh (useStartKrogerSync). */
export function useSaveKrogerPick() {
  const userId = useCurrentUserId();
  return useMutation({
    mutationFn: ({
      ingredientId,
      product,
      quantity,
    }: {
      ingredientId: string;
      product: Pick<KrogerProduct, "productId" | "upc" | "description" | "size">;
      quantity: number;
    }) => {
      if (!userId) throw new Error("Sign in to use Kroger.");
      return saveKrogerPick(userId, ingredientId, product, quantity);
    },
  });
}

/**
 * Adding the list to the user's Kroger cart. When it fails (often because
 * their Kroger sign-in expired, which the function then forgets), the
 * connection status is checked again so the page can offer to reconnect.
 */
export function useAddToKrogerCart() {
  const client = useQueryClient();
  const userId = useCurrentUserId();
  return useMutation({
    mutationFn: ({
      items,
      fulfillment,
    }: {
      items: ReadonlyArray<{ upc: string; quantity: number }>;
      fulfillment: KrogerFulfillment;
    }) => addToKrogerCart(items, fulfillment),
    onError: () => {
      if (userId) void client.invalidateQueries({ queryKey: krogerKeys.connection(userId) });
    },
  });
}

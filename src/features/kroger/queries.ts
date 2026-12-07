import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCurrentUserId } from "../../lib/auth/sessionContext";
import {
  connectKroger,
  disconnectKroger,
  getKrogerConnection,
  getKrogerSignInUrl,
  searchKrogerStores,
} from "./api";
import type { KrogerConnection } from "./types";
import { createSignInState, krogerCallbackUrl, savePendingSignIn } from "./utils/krogerSignIn";

// The only module in kroger that talks to TanStack Query (see "Data loading"
// in CLAUDE.md).

export const krogerKeys = {
  all: ["kroger"] as const,
  user: (userId: string) => [...krogerKeys.all, userId] as const,
  stores: (userId: string, zipCode: string) => [...krogerKeys.user(userId), "stores", zipCode] as const,
  connection: (userId: string) => [...krogerKeys.user(userId), "connection"] as const,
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

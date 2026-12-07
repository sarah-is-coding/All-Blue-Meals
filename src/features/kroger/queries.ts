import { useQuery } from "@tanstack/react-query";
import { useCurrentUserId } from "../../lib/auth/sessionContext";
import { searchKrogerStores } from "./api";

// The only module in kroger that talks to TanStack Query (see "Data loading"
// in CLAUDE.md).

export const krogerKeys = {
  all: ["kroger"] as const,
  user: (userId: string) => [...krogerKeys.all, userId] as const,
  stores: (userId: string, zipCode: string) => [...krogerKeys.user(userId), "stores", zipCode] as const,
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

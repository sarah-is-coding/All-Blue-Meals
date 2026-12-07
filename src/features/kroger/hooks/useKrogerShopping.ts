import { useMemo, useState } from "react";
import { useKrogerSettings } from "../../../lib/preferences/useKrogerSettings";
import { openExternalPage } from "../../../lib/openExternalPage";
import {
  useAddToKrogerCart,
  useKrogerConnection,
  useKrogerProductMatches,
  useSaveKrogerPick,
  useStartKrogerSignIn,
  useStartKrogerSync,
  type KrogerSyncItem,
} from "../queries";
import type { KrogerPick, KrogerProduct } from "../types";
import { chooseProduct } from "../utils/krogerAvailability";
import { planCart } from "../utils/krogerCart";
import { estimateTotal, type KrogerLine } from "../utils/krogerTotals";

/** A grocery item as Kroger needs it. */
export type KrogerShoppingItem = { name: string; ingredientId?: string };

/** One sync of one build: the remembered picks it was started with. */
type SyncRequest = { builtAt: number; picks: ReadonlyMap<string, KrogerPick> };

/** Picks made on this page, for one build; a new build starts with none. */
type LocalPicks = {
  builtAt: number;
  products: Record<number, KrogerProduct>;
  quantities: Record<number, number>;
};

const NO_LOCAL: LocalPicks = { builtAt: 0, products: {}, quantities: {} };

export const MAX_QUANTITY = 99;

/**
 * Everything the grocery page needs to shop a built list at Kroger
 * (docs/kroger-integration.md):
 * - Sync: nothing is searched until asked, and a new build needs a new sync
 *   (P8). Starting a sync loads the user's remembered picks first; those
 *   items are looked up directly instead of searched (K4).
 * - Each item's product: the user's pick (made now, or remembered), else
 *   Kroger's best match that can be bought now; and its quantity (default
 *   1, or the remembered one, P4). Picks and quantity changes are saved for
 *   next time as they're made.
 * - Which item's options row is open, and the estimated total of the
 *   unticked items (P6, P7).
 * - Adding the unticked items to the Kroger cart (K5), or connecting the
 *   Kroger account first.
 */
export function useKrogerShopping({
  items,
  checked,
  builtAt,
}: {
  items: readonly KrogerShoppingItem[] | null;
  checked: ReadonlySet<number>;
  builtAt: number;
}) {
  const settings = useKrogerSettings();
  const startSync = useStartKrogerSync();
  const savePick = useSaveKrogerPick();

  const [request, setRequest] = useState<SyncRequest | null>(null);
  const current = request?.builtAt === builtAt ? request : null;
  const synced = settings.isSetUp && items !== null && current !== null;

  const syncItems = useMemo<KrogerSyncItem[]>(
    () =>
      (items ?? []).map((item) => {
        const productId = item.ingredientId ? current?.picks.get(item.ingredientId)?.productId : undefined;
        return productId ? { term: item.name, productId } : { term: item.name };
      }),
    [items, current]
  );
  const matches = useKrogerProductMatches(settings.store?.locationId ?? null, syncItems, synced);

  const [localState, setLocal] = useState<LocalPicks>(NO_LOCAL);
  const local = localState.builtAt === builtAt ? localState : { ...NO_LOCAL, builtAt };
  const [openState, setOpen] = useState<{ builtAt: number; index: number } | null>(null);
  const openIndex = openState?.builtAt === builtAt ? openState.index : null;

  const ingredientAt = (index: number) => items?.[index]?.ingredientId;
  const rememberedAt = (index: number): KrogerPick | undefined => {
    const id = ingredientAt(index);
    return id ? current?.picks.get(id) : undefined;
  };

  const productAt = (index: number): KrogerProduct | null =>
    local.products[index] ?? chooseProduct(matches.matches?.[index], settings.fulfillment);
  const quantityAt = (index: number): number => local.quantities[index] ?? rememberedAt(index)?.quantity ?? 1;

  const lines: KrogerLine[] = (matches.matches ?? []).flatMap((_, index) =>
    checked.has(index) ? [] : [{ product: productAt(index), quantity: quantityAt(index) }]
  );

  // ── The cart (K5) ──────────────────────────────────────────────────────────
  const connection = useKrogerConnection({ enabled: synced });
  const startSignIn = useStartKrogerSignIn();
  const addToCart = useAddToKrogerCart();
  const [added, setAdded] = useState<{ builtAt: number; count: number } | null>(null);
  const cartPlan = planCart(lines, settings.fulfillment);

  const updateLocal = (change: (state: LocalPicks) => LocalPicks) =>
    setLocal((previous) => change(previous.builtAt === builtAt ? previous : { ...NO_LOCAL, builtAt }));

  /** Saves the item's product and quantity for next time (if it's a
   *  catalog ingredient). A failed save leaves the pick on this list. */
  const remember = (index: number, product: KrogerProduct, quantity: number) => {
    const ingredientId = ingredientAt(index);
    if (ingredientId) savePick.mutate({ ingredientId, product, quantity });
  };

  return {
    store: settings.store,
    fulfillment: settings.fulfillment,
    synced,
    syncing: startSync.isPending || matches.syncing,
    error: startSync.error?.message || matches.error,
    /** Shown when a pick couldn't be saved for next time. */
    saveError: savePick.error ? savePick.error.message : null,
    truncated: matches.truncated,
    estimate: matches.matches ? estimateTotal(lines, settings.fulfillment) : null,
    /** Sync this list (loading remembered picks first), or refresh it. */
    sync: () => {
      if (synced) {
        matches.refresh();
        return;
      }
      const ingredientIds = [...new Set((items ?? []).flatMap((item) => (item.ingredientId ? [item.ingredientId] : [])))];
      startSync.mutate(ingredientIds, {
        onSuccess: (picks) => setRequest({ builtAt, picks: new Map(picks.map((pick) => [pick.ingredientId, pick])) }),
      });
    },
    matchAt: (index: number) => matches.matches?.[index],
    productAt,
    quantityAt,
    /** The user picked this item's product (now, or remembered). */
    isPicked: (index: number) => index in local.products || matches.matches?.[index]?.picked === true,
    openIndex,
    /** Opens one item's options row (closing any other), or closes it. */
    toggleOptions: (index: number) => setOpen(openIndex === index ? null : { builtAt, index }),
    closeOptions: () => setOpen(null),
    pick: (index: number, product: KrogerProduct) => {
      updateLocal((state) => ({ ...state, products: { ...state.products, [index]: product } }));
      remember(index, product, quantityAt(index));
    },
    cart: {
      plan: cartPlan,
      /** Null while it's being checked. */
      connected: connection.connection ? connection.connection.connected : null,
      adding: addToCart.isPending,
      /** How many items the last add sent, for this build. */
      added: added?.builtAt === builtAt ? added.count : null,
      error: addToCart.error ? addToCart.error.message : connection.error,
      connecting: startSignIn.isPending || startSignIn.isSuccess,
      add: () =>
        addToCart.mutate(
          { items: cartPlan.items, fulfillment: settings.fulfillment },
          { onSuccess: () => setAdded({ builtAt, count: cartPlan.itemCount }) }
        ),
      /** Signs in to Kroger, coming back to the grocery page (the list and
       *  its ticks are kept on this device; picks are saved). */
      connect: () => startSignIn.mutate("/grocery", { onSuccess: (url) => openExternalPage(url) }),
    },
    setQuantity: (index: number, quantity: number) => {
      const next = Math.min(Math.max(Math.round(quantity), 1), MAX_QUANTITY);
      updateLocal((state) => ({ ...state, quantities: { ...state.quantities, [index]: next } }));
      const product = productAt(index);
      if (product) remember(index, product, next);
    },
  };
}

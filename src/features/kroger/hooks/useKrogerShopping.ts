import { useMemo, useState } from "react";
import { useKrogerSettings } from "../../../lib/preferences/useKrogerSettings";
import { useKrogerProductMatches } from "../queries";
import type { KrogerProduct } from "../types";
import { chooseProduct } from "../utils/krogerAvailability";
import { estimateTotal, type KrogerLine } from "../utils/krogerTotals";

type Picks = {
  /** The build these picks belong to; a new build starts with none. */
  builtAt: number;
  products: Record<number, KrogerProduct>;
  quantities: Record<number, number>;
};

const NO_PICKS: Picks = { builtAt: 0, products: {}, quantities: {} };

export const MAX_QUANTITY = 99;

/**
 * Everything the grocery page needs to shop a built list at Kroger
 * (docs/kroger-integration.md): syncing (nothing is searched until asked,
 * and a new build needs a new sync, P8), each item's product (the user's
 * pick, else Kroger's best match that can be bought now), quantities
 * (default 1, P4), which item's options row is open, and the estimated total
 * of the unticked items (P6, P7).
 *
 * Picks last for this list on this page; remembering them across lists is
 * the next step (K4b).
 */
export function useKrogerShopping({
  itemNames,
  checked,
  builtAt,
}: {
  itemNames: readonly string[] | null;
  checked: ReadonlySet<number>;
  builtAt: number;
}) {
  const settings = useKrogerSettings();
  const [syncedBuild, setSyncedBuild] = useState<number | null>(null);
  const synced = settings.isSetUp && itemNames !== null && syncedBuild === builtAt;
  const terms = useMemo(() => itemNames ?? [], [itemNames]);
  const matches = useKrogerProductMatches(settings.store?.locationId ?? null, terms, synced);

  const [picksState, setPicks] = useState<Picks>(NO_PICKS);
  const picks = picksState.builtAt === builtAt ? picksState : { ...NO_PICKS, builtAt };
  const [openState, setOpen] = useState<{ builtAt: number; index: number } | null>(null);
  const openIndex = openState?.builtAt === builtAt ? openState.index : null;

  const productAt = (index: number): KrogerProduct | null =>
    picks.products[index] ?? chooseProduct(matches.matches?.[index], settings.fulfillment);
  const quantityAt = (index: number): number => picks.quantities[index] ?? 1;

  const lines: KrogerLine[] = (matches.matches ?? []).flatMap((_, index) =>
    checked.has(index) ? [] : [{ product: productAt(index), quantity: quantityAt(index) }]
  );

  const updatePicks = (change: (current: Picks) => Picks) =>
    setPicks((previous) => change(previous.builtAt === builtAt ? previous : { ...NO_PICKS, builtAt }));

  return {
    store: settings.store,
    fulfillment: settings.fulfillment,
    synced,
    syncing: matches.syncing,
    error: matches.error,
    truncated: matches.truncated,
    estimate: matches.matches ? estimateTotal(lines, settings.fulfillment) : null,
    /** Sync this list, or refresh it once synced. */
    sync: () => (synced ? matches.refresh() : setSyncedBuild(builtAt)),
    matchAt: (index: number) => matches.matches?.[index],
    productAt,
    quantityAt,
    /** Whether the user picked this item's product themselves. */
    isPicked: (index: number) => index in picks.products,
    openIndex,
    /** Opens one item's options row (closing any other), or closes it. */
    toggleOptions: (index: number) => setOpen(openIndex === index ? null : { builtAt, index }),
    closeOptions: () => setOpen(null),
    pick: (index: number, product: KrogerProduct) =>
      updatePicks((current) => ({ ...current, products: { ...current.products, [index]: product } })),
    setQuantity: (index: number, quantity: number) =>
      updatePicks((current) => ({
        ...current,
        quantities: { ...current.quantities, [index]: Math.min(Math.max(Math.round(quantity), 1), MAX_QUANTITY) },
      })),
  };
}

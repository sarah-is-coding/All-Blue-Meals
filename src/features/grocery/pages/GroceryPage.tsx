import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import PlanBrowser, { type PlanBrowserTab } from "../../meal-plans/components/PlanBrowser";
import SavedPlanList from "../../meal-plans/components/SavedPlanList";
import { opensSavedPlansTab } from "../../meal-plans/utils/savedPlansNavigation";
import GroceryCalendarTab from "../components/GroceryCalendarTab";
import GroceryListCard from "../components/GroceryListCard";
import KrogerCartAction from "../../kroger/components/KrogerCartAction";
import KrogerItemMatch from "../../kroger/components/KrogerItemMatch";
import KrogerOptionsRow from "../../kroger/components/KrogerOptionsRow";
import KrogerSetupTip from "../../kroger/components/KrogerSetupTip";
import KrogerSyncBar from "../../kroger/components/KrogerSyncBar";
import { useKrogerShopping } from "../../kroger/hooks/useKrogerShopping";
import { useGroceryList } from "../queries";
import type { GrocerySource } from "../types";
import { loadGroceryPicker, saveGroceryPicker } from "../utils/groceryViewState";
import { useCurrentUserId } from "../../../lib/auth/sessionContext";
import { usePlanningPeriod } from "../../../lib/preferences/usePlanningPeriod";
import { formatDateRange, toIsoDate } from "../../../lib/utils/dates";
import type { SavedMealPlan } from "../../meal-plans/types";

const sourceLabel = (source: GrocerySource): string =>
  source.kind === "range" ? formatDateRange(source.startIso, source.endIso) : source.planLabel;

export default function GroceryPage() {
  // ── Source: the open Browse plans tab decides what the list is built from ─
  // The Calendar tab uses the picked dates; the Saved plans tab uses the
  // picked plan (none until one is chosen). Each tab keeps its own choice.
  // Coming back from managing saved plans reopens the Saved plans tab.
  // Otherwise the page opens as it was left on this device (see
  // utils/groceryViewState.ts), or on the planning period (the user's
  // cadence) that today is in.
  const location = useLocation();
  const userId = useCurrentUserId();
  const [savedPicker] = useState(() => (userId ? loadGroceryPicker(userId) : null));
  const [activeTab, setActiveTab] = useState<PlanBrowserTab>(() =>
    opensSavedPlansTab(location.state) ? "saved" : (savedPicker?.tab ?? "calendar")
  );
  const period = usePlanningPeriod();
  const [range, setRange] = useState(() => savedPicker?.range ?? period.around(toIsoDate(new Date())));
  const [selectedPlan, setSelectedPlan] = useState<SavedMealPlan | null>(savedPicker?.selectedPlan ?? null);

  // Keep the picker on this device (localStorage, outside React).
  useEffect(() => {
    if (userId) saveGroceryPicker(userId, { tab: activeTab, range, selectedPlan });
  }, [userId, activeTab, range, selectedPlan]);
  const source: GrocerySource | null =
    activeTab === "calendar"
      ? { kind: "range", ...range }
      : selectedPlan
        ? {
            kind: "saved_plan",
            planId: selectedPlan.id,
            planLabel: selectedPlan.savedName,
            startDate: selectedPlan.startDate,
            endDate: selectedPlan.endDate,
          }
        : null;

  // ── The built list ────────────────────────────────────────────────────────
  // Building clears the old list first, so each new list starts fresh (no
  // ticks carried over). The list and its ticks are kept on this device.
  const grocery = useGroceryList();

  // A list belongs to the source it was built from, so changing the source
  // (dates, plan, or tab) clears it.
  const clearList = grocery.clear;

  const selectRange = (startIso: string, endIso: string) => {
    setRange({ startIso, endIso });
    clearList();
  };

  const handleSelectSavedPlan = (plan: SavedMealPlan) => {
    // Picking the plan that's already picked keeps its list.
    if (plan.id === selectedPlan?.id) return;
    setSelectedPlan(plan);
    clearList();
  };

  const handleTabChange = (tab: PlanBrowserTab) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    clearList();
  };

  // ── Kroger (docs/kroger-integration.md) ───────────────────────────────────
  // Users with a store can match the built list to Kroger products and pick
  // others; ticked items are left out of the total (P7).
  const krogerItems = useMemo(
    () => grocery.items?.map((item) => ({ name: item.ingredientName, ingredientId: item.ingredientId })) ?? null,
    [grocery.items]
  );
  const kroger = useKrogerShopping({ items: krogerItems, checked: grocery.checked, builtAt: grocery.builtAt });

  const handleGenerate = () => {
    if (source !== null) grocery.build(source);
  };

  // Build sits at the end of each tab: under the dates, or under the saved
  // plans list once you've picked one.
  const buildActions = (
    <div className="grocery-route__build-actions">
      <button
        type="button"
        className="btn btn--primary"
        onClick={handleGenerate}
        disabled={grocery.building || source === null}
      >
        {grocery.building ? "Building…" : "Build Grocery List"}
      </button>
      {grocery.error && (
        <p className="error grocery-route__error">{grocery.error}</p>
      )}
    </div>
  );

  return (
    <section className="workspace-route grocery-route">
      {/* Header */}
      <article className="workspace-card grocery-route__header">
        <h1>Grocery Lists</h1>
      </article>

      <div className="grocery-layout">
        {/* Browse plans comes first in the page so phones show the picker
            above the (still empty) list; on wide screens it sits on the
            right, where the meal planner has it. */}
        <div className="grocery-sidebar">
          <PlanBrowser
            activeTab={activeTab}
            onTabChange={handleTabChange}
            calendar={
              <GroceryCalendarTab
                startIso={range.startIso}
                endIso={range.endIso}
                onChange={selectRange}
                actions={buildActions}
              />
            }
            savedPlans={
              <SavedPlanList
                selectedPlanId={selectedPlan?.id ?? null}
                onSelectedPlanChange={handleSelectSavedPlan}
                belowList={buildActions}
              />
            }
          />
        </div>

        {grocery.items && grocery.source && (
          <div className="grocery-list-area">
            <GroceryListCard
              items={grocery.items}
              sourceLabel={sourceLabel(grocery.source)}
              checked={grocery.checked}
              onToggle={grocery.toggle}
              toolbar={
                kroger.store ? (
                  <KrogerSyncBar
                    storeName={kroger.store.name}
                    synced={kroger.synced}
                    syncing={kroger.syncing}
                    error={kroger.error}
                    estimate={kroger.estimate}
                    truncated={kroger.truncated}
                    notice={kroger.saveError}
                    onSync={kroger.sync}
                  >
                    {kroger.synced && kroger.estimate ? (
                      <KrogerCartAction
                        plan={kroger.cart.plan}
                        connected={kroger.cart.connected}
                        adding={kroger.cart.adding}
                        added={kroger.cart.added}
                        error={kroger.cart.error}
                        connecting={kroger.cart.connecting}
                        onAdd={kroger.cart.add}
                        onConnect={kroger.cart.connect}
                      />
                    ) : null}
                  </KrogerSyncBar>
                ) : (
                  <KrogerSetupTip />
                )
              }
              renderItemExtra={(index) => {
                const match = kroger.matchAt(index);
                const item = grocery.items?.[index];
                if (!match || !item || !kroger.store) return null;
                const optionsId = `kroger-options-${index}`;
                const open = kroger.openIndex === index;
                const product = kroger.productAt(index);
                return (
                  <>
                    <KrogerItemMatch
                      match={match}
                      product={product}
                      picked={kroger.isPicked(index)}
                      quantity={kroger.quantityAt(index)}
                      fulfillment={kroger.fulfillment}
                      optionsId={optionsId}
                      optionsOpen={open}
                      onToggleOptions={() => kroger.toggleOptions(index)}
                    />
                    {open ? (
                      <KrogerOptionsRow
                        id={optionsId}
                        itemName={item.ingredientName}
                        locationId={kroger.store.locationId}
                        // A remembered pick's match is just that product, so
                        // the row searches the item's name instead.
                        firstPage={match.picked ? undefined : match}
                        fulfillment={kroger.fulfillment}
                        selectedProductId={product?.productId ?? null}
                        quantity={kroger.quantityAt(index)}
                        onPick={(picked) => kroger.pick(index, picked)}
                        onQuantityChange={(quantity) => kroger.setQuantity(index, quantity)}
                        onClose={kroger.closeOptions}
                      />
                    ) : null}
                  </>
                );
              }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

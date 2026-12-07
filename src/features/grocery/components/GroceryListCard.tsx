import type { ReactNode } from "react";
import type { GroceryItem, GroceryItemDraft } from "../types";
import GroceryItemGroups from "./GroceryItemGroups";

type Props = {
  /** The built items. */
  items: GroceryItemDraft[];
  /** The dates or plan name, for the title ("Grocery List · …"). */
  sourceLabel: string;
  /** The ticked items, by index in `items`. */
  checked: ReadonlySet<number>;
  onToggle: (index: number, isChecked: boolean) => void;
  /** Shown above the items (e.g. the Kroger sync bar), if any. */
  toolbar?: ReactNode;
  /** Extra detail under an item, by its index in `items`. */
  renderItemExtra?: (index: number) => ReactNode;
};

/** A built checklist. Its ticks are kept by the page (see useGroceryList). */
export default function GroceryListCard({ items, sourceLabel, checked, onToggle, toolbar, renderItemExtra }: Props) {
  const displayItems: GroceryItem[] = items.map((item, idx) => ({
    id: String(idx),
    ...item,
    isChecked: checked.has(idx),
  }));
  const checkedCount = displayItems.filter((item) => item.isChecked).length;

  const handleToggle = (item: GroceryItem, isChecked: boolean) => onToggle(Number(item.id), isChecked);

  return (
    <article className="workspace-card grocery-list">
      <div className="grocery-list__title-group">
        <h2 className="grocery-list__title">{`Grocery List · ${sourceLabel}`}</h2>
        {displayItems.length > 0 && (
          <span className="grocery-list__count">
            {checkedCount}/{displayItems.length} checked
          </span>
        )}
      </div>

      {displayItems.length > 0 ? toolbar : null}

      {displayItems.length === 0 ? (
        <p className="grocery-list__empty">
          No ingredients found for this plan. Make sure your recipes have ingredients added.
        </p>
      ) : (
        <GroceryItemGroups
          items={displayItems}
          onToggle={handleToggle}
          renderItemExtra={renderItemExtra ? (item) => renderItemExtra(Number(item.id)) : undefined}
        />
      )}
    </article>
  );
}

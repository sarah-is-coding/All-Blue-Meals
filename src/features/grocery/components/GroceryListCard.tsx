import type { GroceryItem, GroceryItemDraft } from "../types";
import GroceryItemGroups from "./GroceryItemGroups";

type Props = {
  /** The built items. */
  items: GroceryItemDraft[];
  /** The dates or plan name, for the title ("Grocery List · …"). */
  sourceLabel: string;
  /** When the list was built (ms since 1970), shown so a list kept from
   *  another day reads as such. */
  builtAt: number;
  /** The ticked items, by index in `items`. */
  checked: ReadonlySet<number>;
  onToggle: (index: number, isChecked: boolean) => void;
};

const builtFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** A built checklist. Its ticks are kept by the page (see useGroceryList). */
export default function GroceryListCard({ items, sourceLabel, builtAt, checked, onToggle }: Props) {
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
        <span className="grocery-list__built">{`Built ${builtFormatter.format(builtAt)}`}</span>
        {displayItems.length > 0 && (
          <span className="grocery-list__count">
            {checkedCount}/{displayItems.length} checked
          </span>
        )}
      </div>

      {displayItems.length === 0 ? (
        <p className="grocery-list__empty">
          No ingredients found for this plan. Make sure your recipes have ingredients added.
        </p>
      ) : (
        <GroceryItemGroups items={displayItems} onToggle={handleToggle} />
      )}
    </article>
  );
}

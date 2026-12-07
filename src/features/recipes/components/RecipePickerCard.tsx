import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { useDebouncedValue } from "../../../lib/hooks/useDebouncedValue";
import type { PlannerRecipeSearchCardProps } from "../../meal-plans/types";
import { useRecipeList } from "../queries";
import type { RecipeSummary } from "../types";
import { createDefaultRecipeListFilters } from "../utils/recipeListViewState";
import StarRating from "./StarRating";

/** Fewer, smaller results than the Recipes page: it's a side card. */
const PICKER_PAGE_SIZE = 5;
const SEARCH_DEBOUNCE_MS = 220;
const FILTERS = createDefaultRecipeListFilters();

const totalTime = (recipe: RecipeSummary): string | null => {
  const minutes = (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);
  return minutes > 0 ? `${minutes} min` : null;
};

/**
 * The meal planner's recipe search: a card above Browse plans, opened from
 * a meal slot's "Search recipes". Search the user's recipes, tap one to
 * select it, then open it or add it to the slot. Opening keeps the search in
 * the route state, so "Back to Meal Planner" reopens the card as it was.
 */
export default function RecipePickerCard({
  search,
  slotLabel,
  onSearchChange,
  onAdd,
  adding,
  addError,
  addedRecipeId,
  onClose,
}: PlannerRecipeSearchCardProps) {
  const searchId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const typed = search.term.trim();
  const term = useDebouncedValue(typed, SEARCH_DEBOUNCE_MS);
  const list = useRecipeList({
    searchTerm: typed === "" ? "" : term,
    filters: FILTERS,
    page: search.page,
    pageSize: PICKER_PAGE_SIZE,
  });
  const totalPages = Math.max(1, Math.ceil(list.totalCount / PICKER_PAGE_SIZE));
  const added = addedRecipeId ? list.recipes.find((recipe) => recipe.id === addedRecipeId) : undefined;

  return (
    <article className="workspace-card plan-browser recipe-picker" aria-labelledby={`${searchId}-heading`}>
      <div className="recipe-picker__header">
        <h2 id={`${searchId}-heading`} className="plan-browser__heading">
          Find a recipe
        </h2>
        <button type="button" className="recipe-picker__close" aria-label="Close recipe search" onClick={onClose}>
          ×
        </button>
      </div>
      <p className="recipe-picker__slot">
        For <strong>{slotLabel}</strong>
      </p>

      <label htmlFor={searchId} className="sr-only">
        Search your recipes
      </label>
      <input
        id={searchId}
        type="search"
        className="recipe-picker__search"
        placeholder="Search your recipes..."
        value={search.term}
        onChange={(event) => {
          setSelectedId(null);
          onSearchChange(event.target.value, 1);
        }}
      />

      {list.error ? (
        <p className="error" role="alert">
          {list.error}
        </p>
      ) : list.loading ? (
        <p className="recipe-picker__status">Loading recipes…</p>
      ) : list.recipes.length === 0 ? (
        <p className="recipe-picker__status">No recipes match. Try another search.</p>
      ) : (
        <ul
          className={`recipe-picker__list${list.updating ? " recipe-picker__list--updating" : ""}`}
          aria-label="Recipes"
          aria-busy={list.updating}
        >
          {list.recipes.map((recipe) => {
            const selected = recipe.id === selectedId;
            const time = totalTime(recipe);
            return (
              <li key={recipe.id} className={`recipe-pick${selected ? " recipe-pick--selected" : ""}`}>
                <button
                  type="button"
                  className="recipe-pick__select"
                  aria-pressed={selected}
                  onClick={() => setSelectedId(selected ? null : recipe.id)}
                >
                  <span className="recipe-pick__title">{recipe.title}</span>
                  <span className="recipe-pick__meta">
                    {time ? <span>{time}</span> : null}
                    <StarRating value={recipe.rating} size="sm" />
                  </span>
                </button>
                {selected ? (
                  <div className="recipe-pick__actions">
                    <Link
                      className="btn btn--ghost btn--small"
                      to={`/recipes/${recipe.id}`}
                      state={{ from: "meal-planner", recipeSearch: search }}
                    >
                      Open recipe
                    </Link>
                    <button
                      type="button"
                      className="btn btn--primary btn--small"
                      disabled={adding}
                      onClick={() => {
                        onAdd(recipe.id);
                        setSelectedId(null);
                      }}
                    >
                      {adding ? "Adding…" : `Add to ${slotLabel}`}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {added ? (
        <p className="message recipe-picker__added" role="status">
          Added {added.title} to {slotLabel}.
        </p>
      ) : null}
      {addError ? (
        <p className="error" role="alert">
          {addError}
        </p>
      ) : null}

      {totalPages > 1 ? (
        <nav className="recipe-picker__pages" aria-label="Recipe search pages">
          <button
            type="button"
            className="btn btn--ghost btn--small"
            disabled={search.page <= 1}
            onClick={() => onSearchChange(search.term, search.page - 1)}
          >
            Previous
          </button>
          <span className="recipe-picker__page-count">
            {search.page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            disabled={search.page >= totalPages}
            onClick={() => onSearchChange(search.term, search.page + 1)}
          >
            Next
          </button>
        </nav>
      ) : null}
    </article>
  );
}

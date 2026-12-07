import { CATEGORY_CODES, type IngredientCategory } from "../../ingredients/categories/codes";
import type { SavedMealPlan } from "../../meal-plans/types";
import type { GroceryItemDraft, GrocerySource } from "../types";

// The grocery page is kept on this device, so leaving the page (or closing
// the browser in the store) and coming back shows the same list, with the
// same ticks, and the same dates or plan picked. It's kept in localStorage,
// not on the server, so ticking stays instant (AGENTS.md → Grocery
// Aggregation Agent). Each value records the user it belongs to and is
// ignored for anyone else; useSessionCache also clears it on sign-out.

const LIST_KEY = "planmymeals:grocery:list";
const PICKER_KEY = "planmymeals:grocery:picker";

/** A built list as it was left: its items, when it was built, and its ticks
 *  (by item index). */
export type SavedGroceryList = {
  source: GrocerySource;
  items: GroceryItemDraft[];
  builtAt: number;
  checked: number[];
};

/** What the page's Browse plans card had picked. */
export type GroceryPickerState = {
  tab: "calendar" | "saved";
  range: { startIso: string; endIso: string };
  selectedPlan: SavedMealPlan | null;
};

// ── Reading stored values (they're unknown until checked) ──────────────────

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isString = (value: unknown): value is string => typeof value === "string";

const CATEGORIES: readonly string[] = CATEGORY_CODES;
const isCategory = (value: unknown): value is IngredientCategory =>
  typeof value === "string" && CATEGORIES.includes(value);

const parseSource = (value: unknown): GrocerySource | null => {
  if (!isRecord(value)) return null;
  if (value.kind === "range" && isIsoDate(value.startIso) && isIsoDate(value.endIso)) {
    return { kind: "range", startIso: value.startIso, endIso: value.endIso };
  }
  if (
    value.kind === "saved_plan" &&
    isString(value.planId) &&
    isString(value.planLabel) &&
    isIsoDate(value.startDate) &&
    isIsoDate(value.endDate)
  ) {
    return {
      kind: "saved_plan",
      planId: value.planId,
      planLabel: value.planLabel,
      startDate: value.startDate,
      endDate: value.endDate,
    };
  }
  return null;
};

const parseItem = (value: unknown): GroceryItemDraft | null => {
  if (
    !isRecord(value) ||
    !(value.ingredientId === undefined || isString(value.ingredientId)) ||
    !isString(value.ingredientName) ||
    !isString(value.quantity) ||
    !isString(value.unit) ||
    !(value.category === null || isCategory(value.category)) ||
    !Array.isArray(value.substitutes) ||
    !value.substitutes.every(isString)
  ) {
    return null;
  }
  return {
    ...(isString(value.ingredientId) ? { ingredientId: value.ingredientId } : {}),
    ingredientName: value.ingredientName,
    quantity: value.quantity,
    unit: value.unit,
    category: value.category,
    substitutes: value.substitutes,
  };
};

const parsePlan = (value: unknown): SavedMealPlan | null =>
  isRecord(value) &&
  isString(value.id) &&
  isString(value.savedName) &&
  isIsoDate(value.startDate) &&
  isIsoDate(value.endDate)
    ? { id: value.id, savedName: value.savedName, startDate: value.startDate, endDate: value.endDate }
    : null;

/** The stored value for this user, or null (missing, someone else's, or not JSON). */
const readForUser = (key: string, userId: string): UnknownRecord | null => {
  if (typeof window === "undefined") return null;
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    return isRecord(parsed) && parsed.userId === userId ? parsed : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: UnknownRecord): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): the page still works, it just
    // won't be remembered.
  }
};

// ── The built list ──────────────────────────────────────────────────────────

/** The user's saved list, or null when there's none or it doesn't check out. */
export const loadGroceryList = (userId: string): SavedGroceryList | null => {
  const stored = readForUser(LIST_KEY, userId);
  if (!stored) return null;
  const source = parseSource(stored.source);
  const builtAt = stored.builtAt;
  if (!source || typeof builtAt !== "number" || !Array.isArray(stored.items)) return null;

  const items: GroceryItemDraft[] = [];
  for (const raw of stored.items) {
    const item = parseItem(raw);
    if (!item) return null;
    items.push(item);
  }
  const checked = Array.isArray(stored.checked)
    ? stored.checked.filter(
        (index): index is number => Number.isInteger(index) && index >= 0 && index < items.length
      )
    : [];
  return { source, items, builtAt, checked };
};

export const saveGroceryList = (userId: string, list: SavedGroceryList): void =>
  write(LIST_KEY, { userId, ...list });

export const clearGroceryList = (): void => {
  if (typeof window !== "undefined") window.localStorage.removeItem(LIST_KEY);
};

// ── The picker ──────────────────────────────────────────────────────────────

/** The user's saved picker, or null when there's none or it doesn't check out. */
export const loadGroceryPicker = (userId: string): GroceryPickerState | null => {
  const stored = readForUser(PICKER_KEY, userId);
  if (!stored || !isRecord(stored.range)) return null;
  const { startIso, endIso } = stored.range;
  if (!isIsoDate(startIso) || !isIsoDate(endIso)) return null;
  return {
    tab: stored.tab === "saved" ? "saved" : "calendar",
    range: { startIso, endIso },
    selectedPlan: parsePlan(stored.selectedPlan),
  };
};

export const saveGroceryPicker = (userId: string, picker: GroceryPickerState): void =>
  write(PICKER_KEY, { userId, ...picker });

/** Forget everything (sign-out or a different user). */
export const clearGroceryViewState = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LIST_KEY);
  window.localStorage.removeItem(PICKER_KEY);
};

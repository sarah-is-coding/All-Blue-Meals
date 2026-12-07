// Matching grocery list items to Kroger products at the user's store (Kroger
// Products API). One search per item, a few at a time; the top few products
// come back with their prices at that store and how many others matched.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

import { getWithAppToken, KrogerError } from "./krogerClient.ts";

export type KrogerProduct = {
  productId: string;
  upc: string;
  description: string;
  brand: string;
  /** "1 lb", "16 oz", "12 ct" (may be empty). */
  size: string;
  /** Prices at the store, in dollars; null when Kroger gives none. */
  regularPrice: number | null;
  /** The sale price, only when lower than the regular price. */
  salePrice: number | null;
  /** Kroger's stock level at the store; null when Kroger doesn't say. */
  stockLevel: StockLevel | null;
  /** How it can be bought from the store; null when Kroger doesn't say.
   *  `instore` only means the store sells it, not that it's in stock. */
  fulfillment: { instore: boolean; curbside: boolean; delivery: boolean; shiptohome: boolean } | null;
  /** A small photo of the front (Kroger's own URL), or null. */
  imageUrl: string | null;
};

export type StockLevel = "HIGH" | "LOW" | "TEMPORARILY_OUT_OF_STOCK";
const STOCK_LEVELS: readonly string[] = ["HIGH", "LOW", "TEMPORARILY_OUT_OF_STOCK"];
const isStockLevel = (value: unknown): value is StockLevel => typeof value === "string" && STOCK_LEVELS.includes(value);

export type KrogerMatch = {
  /** The best matches first (up to OPTIONS_PER_ITEM). */
  options: KrogerProduct[];
  /** How many products matched in all ("+N options" uses this). */
  total: number;
  /** The term that found these, when a shorter one had to be tried
   *  ("parsley" for "flat-leaf parsley"); otherwise absent. */
  searchedTerm?: string;
  /** The user's remembered product: `options` is just that product. */
  picked?: true;
  /** The user had a remembered product, but the store doesn't have it
   *  now; `options` are the name search's instead. */
  pickMissing?: true;
};

/** Products per item on sync. Asking for 10 instead of 5 is still one call
 *  per item; it just fills the options row's first view. */
export const OPTIONS_PER_ITEM = 10;
/** Searches in flight at once, so a long list doesn't burst Kroger. */
const CONCURRENCY = 4;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");

const price = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null;

/** Photo sizes small enough for a list card, best first. */
const IMAGE_SIZES = ["medium", "small", "thumbnail"];

/**
 * The front photo's URL at a card-sized size, from Kroger's `images`
 * ([{ perspective, featured, sizes: [{ size, url }] }]). Only Kroger's own
 * https URLs are passed on, so the app never loads an image from elsewhere.
 */
export function pickImageUrl(images: unknown): string | null {
  if (!Array.isArray(images)) return null;
  const views = images.filter(isRecord);
  const view =
    views.find((image) => image.featured === true) ?? views.find((image) => image.perspective === "front") ?? views[0];
  const sizes = view && Array.isArray(view.sizes) ? view.sizes.filter(isRecord) : [];
  for (const wanted of IMAGE_SIZES) {
    const url = sizes.find((size) => size.size === wanted)?.url;
    if (typeof url === "string" && url.startsWith("https://www.kroger.com/")) return url;
  }
  return null;
}

const toProduct = (value: unknown): KrogerProduct | null => {
  if (!isRecord(value)) return null;
  const productId = text(value.productId, 40);
  const upc = text(value.upc, 40);
  const description = text(value.description, 200);
  if (!productId || !/^\d{1,40}$/.test(upc) || !description) return null;

  const items = Array.isArray(value.items) ? value.items : [];
  const item = isRecord(items[0]) ? items[0] : {};
  const prices = isRecord(item.price) ? item.price : {};
  const regularPrice = price(prices.regular);
  const promo = price(prices.promo);
  const inventory = isRecord(item.inventory) ? item.inventory : {};
  const ways = isRecord(item.fulfillment) ? item.fulfillment : null;
  return {
    productId,
    upc,
    description,
    brand: text(value.brand, 80),
    size: text(item.size, 60),
    regularPrice,
    salePrice: promo !== null && (regularPrice === null || promo < regularPrice) ? promo : null,
    stockLevel: isStockLevel(inventory.stockLevel) ? inventory.stockLevel : null,
    fulfillment: ways
      ? {
          instore: ways.instore === true,
          curbside: ways.curbside === true,
          delivery: ways.delivery === true,
          shiptohome: ways.shiptohome === true,
        }
      : null,
    imageUrl: pickImageUrl(value.images),
  };
};

/** One search's answer, checked: unusable products are dropped. */
export function mapProducts(body: unknown, limit = OPTIONS_PER_ITEM): KrogerMatch {
  const data = isRecord(body) && Array.isArray(body.data) ? body.data : [];
  const options = data
    .map(toProduct)
    .filter((product): product is KrogerProduct => product !== null)
    .slice(0, limit);
  const meta = isRecord(body) && isRecord(body.meta) ? body.meta : {};
  const pagination = isRecord(meta.pagination) ? meta.pagination : {};
  const total = typeof pagination.total === "number" && pagination.total >= options.length ? pagination.total : options.length;
  return { options, total };
}

/** Kroger needs at least 3 characters to search. */
export const isSearchable = (term: string): boolean => term.trim().length >= 3;

/** "mushrooms" → "mushroom", "tomatoes" → "tomato", "berries" → "berry";
 *  other words unchanged. */
export function singular(word: string): string {
  const lower = word.toLowerCase();
  if (lower.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (lower.endsWith("oes") || lower.endsWith("ches") || lower.endsWith("shes")) return word.slice(0, -2);
  // Not plurals: "asparagus", "hummus", "swiss", "glass", "pastis".
  if (/(us|ss|is)$/.test(lower)) return word;
  if (lower.endsWith("s") && word.length > 3) return word.slice(0, -1);
  return word;
}

/**
 * Other terms to try when a name finds nothing, most specific first: the
 * same name with its last word singular ("oyster mushroom"), since Kroger's
 * search can miss a plural; then the last two words, then the last word
 * ("cheese tortellini", "tortellini"), since it gives up on long, specific
 * names. At most three, each searchable and different.
 */
export function fallbackTerms(term: string): string[] {
  // Hyphenated words stay whole ("flat-leaf" isn't a product on its own).
  const words = term.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? "";
  const candidates = [
    [...words.slice(0, -1), singular(last)].join(" "),
    words.slice(-2).join(" "),
    words.slice(-1).join(" "),
  ];
  const tried = new Set([term.trim().toLowerCase()]);
  const result: string[] = [];
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (!isSearchable(candidate) || tried.has(key)) continue;
    tried.add(key);
    result.push(candidate);
  }
  return result;
}

/** A product by its id at the store, or null when the store doesn't have
 *  it (Kroger answers 404, or with nothing usable). */
export async function productById(
  locationId: string,
  productId: string,
  getAppToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch
): Promise<KrogerProduct | null> {
  try {
    const body = await getWithAppToken(
      `/products/${encodeURIComponent(productId)}`,
      { "filter.locationId": locationId },
      getAppToken,
      fetchFn
    );
    return isRecord(body) ? toProduct(body.data) : null;
  } catch (error) {
    if (error instanceof KrogerError && error.krogerStatus === 429) throw error;
    return null;
  }
}

/**
 * Searches each term at the store; results by the caller's keys. A term that
 * can't be searched, or whose search fails, gets no options. Kroger being
 * busy (429) stops the whole sync, so the app can say so.
 */
export async function matchProducts(
  locationId: string,
  items: ReadonlyArray<{ key: string; term: string; productId?: string }>,
  getAppToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch
): Promise<Record<string, KrogerMatch>> {
  const results: Record<string, KrogerMatch> = {};
  const queue = [...items];

  const search = async (term: string): Promise<KrogerMatch> => {
    try {
      const body = await getWithAppToken(
        "/products",
        {
          "filter.term": term.trim(),
          "filter.locationId": locationId,
          "filter.limit": String(OPTIONS_PER_ITEM),
        },
        getAppToken,
        fetchFn
      );
      return mapProducts(body);
    } catch (error) {
      if (error instanceof KrogerError && error.krogerStatus === 429) throw error;
      return { options: [], total: 0 };
    }
  };

  const searchOne = async ({ key, term, productId }: { key: string; term: string; productId?: string }) => {
    // A remembered pick: look it up directly (one call, like a search).
    if (productId) {
      const product = await productById(locationId, productId, getAppToken, fetchFn);
      if (product) {
        results[key] = { options: [product], total: 1, picked: true };
        return;
      }
    }
    let match: KrogerMatch = isSearchable(term) ? await search(term) : { options: [], total: 0 };
    // Nothing found: try the other terms, at most three more calls.
    for (const shorter of match.options.length === 0 ? fallbackTerms(term) : []) {
      const retry = await search(shorter);
      if (retry.options.length > 0) {
        match = { ...retry, searchedTerm: shorter };
        break;
      }
    }
    results[key] = productId ? { ...match, pickMissing: true } : match;
  };

  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await searchOne(next);
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return results;
}

/** How many more options one page loads (the options row, K4). Kroger
 *  allows 50; 20 keeps a page light while halving the calls of pages of 10. */
export const OPTIONS_PAGE_SIZE = 20;

/** Kroger won't page past this many results (the app stops well before). */
export const MAX_OPTIONS_START = 250;

/** One page of a term's products at the store, from `start`, for the
 *  options row: scrolling loads the next page, searching starts at 0. */
export async function productOptionsPage(
  locationId: string,
  term: string,
  start: number,
  getAppToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch
): Promise<KrogerMatch> {
  const body = await getWithAppToken(
    "/products",
    {
      "filter.term": term.trim(),
      "filter.locationId": locationId,
      "filter.start": String(start),
      "filter.limit": String(OPTIONS_PAGE_SIZE),
    },
    getAppToken,
    fetchFn
  );
  return mapProducts(body, OPTIONS_PAGE_SIZE);
}

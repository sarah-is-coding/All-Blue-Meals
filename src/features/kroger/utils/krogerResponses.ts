// The kroger edge function's answers, checked before use (they arrive as
// unknown JSON).

import type { KrogerConnection, KrogerMatch, KrogerProduct, KrogerStockLevel, KrogerStoreOption } from "../types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const toStoreOption = (value: unknown): KrogerStoreOption | null =>
  isRecord(value) &&
  typeof value.locationId === "string" &&
  value.locationId !== "" &&
  typeof value.name === "string" &&
  value.name !== ""
    ? {
        locationId: value.locationId,
        name: value.name,
        address: typeof value.address === "string" ? value.address : "",
      }
    : null;

/** The stores in a `locations` answer; anything malformed is left out. */
export function readStoresResponse(data: unknown): KrogerStoreOption[] {
  const stores = isRecord(data) ? data.stores : null;
  if (!Array.isArray(stores)) return [];
  return stores.map(toStoreOption).filter((store): store is KrogerStoreOption => store !== null);
}

/** A connection answer (`connect`, `status`, `disconnect`); anything odd
 *  reads as not connected. */
export function readConnectionResponse(data: unknown): KrogerConnection {
  if (!isRecord(data) || data.connected !== true) return { connected: false, connectedAt: null };
  return { connected: true, connectedAt: typeof data.connectedAt === "string" ? data.connectedAt : null };
}

/** The Kroger sign-in page to send the user to. Only Kroger's own address is
 *  accepted, so a bad answer can never send the user somewhere else. */
export function readAuthorizeUrlResponse(data: unknown): string {
  const url = isRecord(data) && typeof data.url === "string" ? data.url : "";
  if (!url.startsWith("https://api.kroger.com/")) throw new Error("Couldn't start connecting to Kroger. Try again.");
  return url;
}

const priceOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

const STOCK_LEVELS: readonly string[] = ["HIGH", "LOW", "TEMPORARILY_OUT_OF_STOCK"];
const isStockLevel = (value: unknown): value is KrogerStockLevel =>
  typeof value === "string" && STOCK_LEVELS.includes(value);

/** Kroger's pickup is "curbside". */
const availableFor = (value: unknown): KrogerProduct["availableFor"] =>
  isRecord(value) ? { pickup: value.curbside === true, delivery: value.delivery === true } : null;

const toProduct = (value: unknown): KrogerProduct | null =>
  isRecord(value) &&
  typeof value.productId === "string" &&
  value.productId !== "" &&
  typeof value.upc === "string" &&
  value.upc !== "" &&
  typeof value.description === "string" &&
  value.description !== ""
    ? {
        productId: value.productId,
        upc: value.upc,
        description: value.description,
        brand: typeof value.brand === "string" ? value.brand : "",
        size: typeof value.size === "string" ? value.size : "",
        regularPrice: priceOrNull(value.regularPrice),
        salePrice: priceOrNull(value.salePrice),
        stockLevel: isStockLevel(value.stockLevel) ? value.stockLevel : null,
        availableFor: availableFor(value.fulfillment),
        // Only Kroger's own images are ever loaded.
        imageUrl:
          typeof value.imageUrl === "string" && value.imageUrl.startsWith("https://www.kroger.com/")
            ? value.imageUrl
            : null,
      }
    : null;

/** One match ({ options, total, searchedTerm? }), or null when malformed. */
function readMatch(raw: unknown): KrogerMatch | null {
  if (!isRecord(raw) || !Array.isArray(raw.options)) return null;
  const options = raw.options.map(toProduct).filter((product): product is KrogerProduct => product !== null);
  const total = typeof raw.total === "number" && raw.total >= options.length ? raw.total : options.length;
  const searchedTerm = typeof raw.searchedTerm === "string" && raw.searchedTerm ? raw.searchedTerm : undefined;
  return {
    options,
    total,
    ...(searchedTerm ? { searchedTerm } : {}),
    ...(raw.picked === true ? { picked: true } : {}),
    ...(raw.pickMissing === true ? { pickMissing: true } : {}),
  };
}

/** A `products` answer: matches by the keys sent; malformed products are
 *  left out, and a missing key means no match. */
export function readMatchesResponse(data: unknown): Record<string, KrogerMatch> {
  const matches = isRecord(data) && isRecord(data.matches) ? data.matches : {};
  const result: Record<string, KrogerMatch> = {};
  for (const [key, raw] of Object.entries(matches)) {
    const match = readMatch(raw);
    if (match) result[key] = match;
  }
  return result;
}

/** A `product-options` answer: one page of products. */
export function readOptionsPageResponse(data: unknown): KrogerMatch {
  return readMatch(data) ?? { options: [], total: 0 };
}

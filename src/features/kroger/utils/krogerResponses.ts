// The kroger edge function's answers, checked before use (they arrive as
// unknown JSON).

import type { KrogerStoreOption } from "../types";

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

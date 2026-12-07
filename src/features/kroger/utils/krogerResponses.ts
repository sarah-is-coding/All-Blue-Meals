// The kroger edge function's answers, checked before use (they arrive as
// unknown JSON).

import type { KrogerConnection, KrogerStoreOption } from "../types";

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

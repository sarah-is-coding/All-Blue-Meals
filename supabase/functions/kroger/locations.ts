// Finding Kroger-family stores near a ZIP code (Kroger Locations API), mapped
// to just what the app shows and saves.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

import { getWithAppToken } from "./krogerClient.ts";

export type KrogerStoreOption = {
  locationId: string;
  /** The store's name as Kroger gives it ("Kroger Hyde Park"). */
  name: string;
  /** One line: "3760 Paxton Ave, Cincinnati, OH 45209". */
  address: string;
};

/** How many stores to offer, and how far to look. */
const LIMIT = "10";
const RADIUS_MILES = "25";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const toStoreOption = (location: unknown): KrogerStoreOption | null => {
  if (!isRecord(location)) return null;
  const locationId = text(location.locationId);
  const name = text(location.name);
  if (!/^[A-Za-z0-9]{1,20}$/.test(locationId) || !name) return null;

  const address = isRecord(location.address) ? location.address : {};
  const stateZip = [text(address.state), text(address.zipCode)].filter(Boolean).join(" ");
  return {
    locationId,
    name: name.slice(0, 120),
    address: [text(address.addressLine1), text(address.city), stateZip].filter(Boolean).join(", "),
  };
};

/** Kroger's answer, checked: stores without an id or name are dropped. */
export function mapLocations(body: unknown): KrogerStoreOption[] {
  const data = isRecord(body) ? body.data : null;
  if (!Array.isArray(data)) return [];
  return data.map(toStoreOption).filter((store): store is KrogerStoreOption => store !== null);
}

export async function findStoresNear(
  zipCode: string,
  getAppToken: () => Promise<string>,
  fetchFn: typeof fetch = fetch
): Promise<KrogerStoreOption[]> {
  const body = await getWithAppToken(
    "/locations",
    { "filter.zipCode.near": zipCode, "filter.radiusInMiles": RADIUS_MILES, "filter.limit": LIMIT },
    getAppToken,
    fetchFn
  );
  return mapLocations(body);
}

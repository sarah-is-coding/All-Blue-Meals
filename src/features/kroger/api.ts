// Everything Kroger goes through the kroger edge function
// (supabase/functions/kroger), which holds the Kroger credentials and the
// user's Kroger sign-in.

import { resolveEdgeFunctionError } from "../../lib/edgeFunctionError";
import { supabase } from "../../lib/supabaseClient";
import type { KrogerConnection, KrogerMatch, KrogerStoreOption } from "./types";
import {
  readAuthorizeUrlResponse,
  readConnectionResponse,
  readMatchesResponse,
  readOptionsPageResponse,
  readStoresResponse,
} from "./utils/krogerResponses";

/** Calls one action of the kroger function; its JSON, still unchecked. */
async function invokeKroger(body: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke<unknown>("kroger", { body });
  if (error) throw await resolveEdgeFunctionError(error);
  return data;
}

/** Kroger-family stores near a 5-digit ZIP code, nearest first. */
export async function searchKrogerStores(zipCode: string): Promise<KrogerStoreOption[]> {
  return readStoresResponse(await invokeKroger({ action: "locations", zipCode }));
}

/** Kroger's sign-in page for this user, which sends them back to
 *  `redirectUri` with `state` (checked on return). */
export async function getKrogerSignInUrl(redirectUri: string, state: string): Promise<string> {
  return readAuthorizeUrlResponse(await invokeKroger({ action: "authorize-url", redirectUri, state }));
}

/** Finishes signing in with the code Kroger sent back. */
export async function connectKroger(code: string, redirectUri: string): Promise<KrogerConnection> {
  return readConnectionResponse(await invokeKroger({ action: "connect", code, redirectUri }));
}

export async function getKrogerConnection(): Promise<KrogerConnection> {
  return readConnectionResponse(await invokeKroger({ action: "status" }));
}

/** Forgets the user's Kroger sign-in. */
export async function disconnectKroger(): Promise<KrogerConnection> {
  return readConnectionResponse(await invokeKroger({ action: "disconnect" }));
}

/** Matches each item (by its search term) to products at the store; the
 *  matches by item key. */
export async function matchKrogerProducts(
  locationId: string,
  items: ReadonlyArray<{ key: string; term: string }>
): Promise<Record<string, KrogerMatch>> {
  return readMatchesResponse(await invokeKroger({ action: "products", locationId, items }));
}

/** One page of products for a term at the store, from `start` (the options
 *  row: scrolling loads the next page; searching starts at 0). */
export async function getKrogerProductOptions(locationId: string, term: string, start: number): Promise<KrogerMatch> {
  return readOptionsPageResponse(await invokeKroger({ action: "product-options", locationId, term, start }));
}

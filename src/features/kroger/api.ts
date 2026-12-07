// Everything Kroger goes through the kroger edge function
// (supabase/functions/kroger), which holds the Kroger credentials and the
// user's Kroger sign-in.

import { resolveEdgeFunctionError } from "../../lib/edgeFunctionError";
import { supabase } from "../../lib/supabaseClient";
import type { Tables } from "../../lib/db/database.types";
import type { KrogerFulfillment } from "../../lib/preferences/types";
import type { KrogerConnection, KrogerMatch, KrogerPick, KrogerProduct, KrogerStoreOption } from "./types";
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
  items: ReadonlyArray<{ key: string; term: string; productId?: string }>
): Promise<Record<string, KrogerMatch>> {
  return readMatchesResponse(await invokeKroger({ action: "products", locationId, items }));
}

/** One page of products for a term at the store, from `start` (the options
 *  row: scrolling loads the next page; searching starts at 0). */
export async function getKrogerProductOptions(locationId: string, term: string, start: number): Promise<KrogerMatch> {
  return readOptionsPageResponse(await invokeKroger({ action: "product-options", locationId, term, start }));
}

// ── Remembered picks (kroger_product_picks; owner-only RLS) ─────────────────

type PickRow = Pick<
  Tables<"kroger_product_picks">,
  "ingredient_id" | "product_id" | "upc" | "description" | "size" | "quantity"
>;

const PICK_COLUMNS = "ingredient_id,product_id,upc,description,size,quantity";

const toPick = (row: PickRow): KrogerPick => ({
  ingredientId: row.ingredient_id,
  productId: row.product_id,
  upc: row.upc,
  description: row.description,
  size: row.size,
  quantity: row.quantity,
});

/** The user's remembered products for these ingredients. */
export async function listKrogerPicks(userId: string, ingredientIds: readonly string[]): Promise<KrogerPick[]> {
  if (ingredientIds.length === 0) return [];
  const { data, error } = await supabase
    .from("kroger_product_picks")
    .select(PICK_COLUMNS)
    .eq("user_id", userId)
    .in("ingredient_id", [...ingredientIds])
    .returns<PickRow[]>();
  if (error) throw new Error("Couldn't load your Kroger picks. Try again.", { cause: error });
  return (data ?? []).map(toPick);
}

/** Remembers the product (and how many) for an ingredient, replacing any
 *  earlier pick. */
export async function saveKrogerPick(
  userId: string,
  ingredientId: string,
  product: Pick<KrogerProduct, "productId" | "upc" | "description" | "size">,
  quantity: number
): Promise<KrogerPick> {
  const { data, error } = await supabase
    .from("kroger_product_picks")
    .upsert(
      {
        user_id: userId,
        ingredient_id: ingredientId,
        product_id: product.productId,
        upc: product.upc,
        description: product.description.slice(0, 200),
        size: product.size.slice(0, 60),
        quantity,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,ingredient_id" }
    )
    .select(PICK_COLUMNS)
    .single<PickRow>();
  if (error || !data) throw new Error("Couldn't remember that pick. It still applies to this list.", { cause: error });
  return toPick(data);
}

/** Adds products to the user's Kroger cart (their saved sign-in, on the
 *  server). Asks them to connect again when the sign-in is gone. */
export async function addToKrogerCart(
  items: ReadonlyArray<{ upc: string; quantity: number }>,
  fulfillment: KrogerFulfillment
): Promise<{ added: number }> {
  const data = await invokeKroger({ action: "cart-add", items, fulfillment });
  const added = typeof data === "object" && data !== null && "added" in data ? data.added : null;
  return { added: typeof added === "number" ? added : items.length };
}

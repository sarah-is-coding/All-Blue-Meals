// Everything Kroger goes through the kroger edge function
// (supabase/functions/kroger), which holds the Kroger credentials.

import { resolveEdgeFunctionError } from "../../lib/edgeFunctionError";
import { supabase } from "../../lib/supabaseClient";
import type { KrogerStoreOption } from "./types";
import { readStoresResponse } from "./utils/krogerResponses";

/** Kroger-family stores near a 5-digit ZIP code, nearest first. */
export async function searchKrogerStores(zipCode: string): Promise<KrogerStoreOption[]> {
  const { data, error } = await supabase.functions.invoke<unknown>("kroger", {
    body: { action: "locations", zipCode },
  });
  if (error) throw await resolveEdgeFunctionError(error);
  return readStoresResponse(data);
}

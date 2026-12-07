// Errors from supabase.functions.invoke, as messages people can read.

import { FunctionsHttpError } from "@supabase/functions-js";

/**
 * When an edge function returns a non-2xx status, Supabase wraps it in a
 * FunctionsHttpError whose `.message` is always the generic "Edge Function
 * returned a non-2xx status code". The function's own message is in the
 * response body (`.context`), so read it from there.
 */
export async function resolveEdgeFunctionError(error: unknown): Promise<Error> {
  if (error instanceof FunctionsHttpError) {
    try {
      const body: unknown = await error.context.json();
      if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" && body.error) {
        return new Error(body.error);
      }
    } catch {
      // The body wasn't JSON: fall through to the generic message.
    }
  }
  return error instanceof Error ? error : new Error("An unexpected error occurred.");
}

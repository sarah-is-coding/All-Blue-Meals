import { FunctionsHttpError } from "@supabase/functions-js";
import { resolveEdgeFunctionError } from "../../lib/edgeFunctionError";

describe("resolveEdgeFunctionError", () => {
  it("uses the function's own error message from the response body", async () => {
    const response = new Response(JSON.stringify({ error: "Kroger is busy right now." }), { status: 503 });
    await expect(resolveEdgeFunctionError(new FunctionsHttpError(response))).resolves.toHaveProperty(
      "message",
      "Kroger is busy right now."
    );
  });

  it("keeps the original error when the body has no message or isn't JSON", async () => {
    const noMessage = new FunctionsHttpError(new Response(JSON.stringify({ ok: false }), { status: 500 }));
    await expect(resolveEdgeFunctionError(noMessage)).resolves.toBe(noMessage);

    const notJson = new FunctionsHttpError(new Response("<html>", { status: 502 }));
    await expect(resolveEdgeFunctionError(notJson)).resolves.toBe(notJson);
  });

  it("wraps something that isn't an Error", async () => {
    await expect(resolveEdgeFunctionError("boom")).resolves.toHaveProperty("message", "An unexpected error occurred.");
  });
});

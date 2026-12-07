// @vitest-environment node
import { getCallerId, publicKeyFrom } from "../../../../../supabase/functions/kroger/caller.ts";

describe("publicKeyFrom", () => {
  it("prefers the new default publishable key, else the legacy anon key", () => {
    expect(publicKeyFrom('{"default":"sb_publishable_x"}', "anon")).toBe("sb_publishable_x");
    expect(publicKeyFrom(undefined, "anon")).toBe("anon");
    expect(publicKeyFrom("nope", undefined)).toBeNull();
  });
});

describe("getCallerId", () => {
  it("asks Supabase Auth whose token it is", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: "user-1" })));

    await expect(getCallerId("https://p.supabase.co", "pk", "Bearer token", fetchFn)).resolves.toBe("user-1");
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://p.supabase.co/auth/v1/user");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
  });

  it("is null when Auth rejects the token or answers oddly", async () => {
    const rejected = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 401 }));
    await expect(getCallerId("https://p.supabase.co", "pk", "Bearer bad", rejected)).resolves.toBeNull();
    const odd = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: 5 })));
    await expect(getCallerId("https://p.supabase.co", "pk", "Bearer t", odd)).resolves.toBeNull();
  });
});

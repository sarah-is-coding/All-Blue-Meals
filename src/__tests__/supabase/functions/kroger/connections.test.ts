// @vitest-environment node
import {
  adminAccessFrom,
  deleteConnection,
  getConnection,
  saveConnection,
  updateRefreshToken,
} from "../../../../../supabase/functions/kroger/connections.ts";

const URL_BASE = "https://project.supabase.co";
const ACCESS = { supabaseUrl: URL_BASE, apiKey: "sb_secret_abc", legacyJwt: false };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("adminAccessFrom", () => {
  it("prefers the new default secret key, sent only as apikey", () => {
    expect(adminAccessFrom(URL_BASE, '{"default":"sb_secret_abc"}', "legacy")).toEqual(ACCESS);
  });

  it("falls back to the legacy service_role key, and is null without any key", () => {
    expect(adminAccessFrom(URL_BASE, undefined, "legacy-jwt")).toEqual({
      supabaseUrl: URL_BASE,
      apiKey: "legacy-jwt",
      legacyJwt: true,
    });
    expect(adminAccessFrom(URL_BASE, "not json", undefined)).toBeNull();
    expect(adminAccessFrom(undefined, '{"default":"k"}', "legacy")).toBeNull();
  });
});

describe("kroger_connections", () => {
  it("reads only the caller's row, with the secret key and no bearer token", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json([{ refresh_token_encrypted: "v1.a.b", connected_at: "2026-12-07T00:00:00Z" }]));

    await expect(getConnection(ACCESS, "user-1", fetchFn)).resolves.toEqual({
      refreshTokenEncrypted: "v1.a.b",
      connectedAt: "2026-12-07T00:00:00Z",
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe(
      `${URL_BASE}/rest/v1/kroger_connections?select=refresh_token_encrypted,connected_at&user_id=eq.user-1`
    );
    const headers = new Headers(init?.headers);
    expect(headers.get("apikey")).toBe("sb_secret_abc");
    expect(headers.get("Authorization")).toBeNull();
  });

  it("is null when the user hasn't connected", async () => {
    await expect(getConnection(ACCESS, "user-1", vi.fn<typeof fetch>().mockResolvedValue(json([])))).resolves.toBeNull();
  });

  it("upserts the encrypted token for the user", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json([{ connected_at: "now" }], 201));

    const connectedAt = await saveConnection(ACCESS, "user-1", "v1.a.b", fetchFn);

    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe(`${URL_BASE}/rest/v1/kroger_connections?on_conflict=user_id&select=connected_at`);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Prefer")).toContain("resolution=merge-duplicates");
    expect(JSON.parse(String(init?.body))).toMatchObject({ user_id: "user-1", refresh_token_encrypted: "v1.a.b" });
    expect(Date.parse(connectedAt)).not.toBeNaN();
  });

  it("deletes only the caller's row", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    await deleteConnection(ACCESS, "user-1", fetchFn);
    const [url, init] = fetchFn.mock.calls[0];
    expect(String(url)).toBe(`${URL_BASE}/rest/v1/kroger_connections?user_id=eq.user-1`);
    expect(init?.method).toBe("DELETE");
  });

  it("fails with the status only (no user data) when the database refuses", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ message: "permission denied" }, 401));
    await expect(getConnection(ACCESS, "user-1", fetchFn)).rejects.toThrow("kroger_connections read failed (401)");
  });

  it("replaces only the caller's token after Kroger rotates it", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    await updateRefreshToken(ACCESS, "user-1", "v1.c.d", fetchFn);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toBe(`${URL_BASE}/rest/v1/kroger_connections?user_id=eq.user-1`);
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toMatchObject({ refresh_token_encrypted: "v1.c.d" });
  });
});

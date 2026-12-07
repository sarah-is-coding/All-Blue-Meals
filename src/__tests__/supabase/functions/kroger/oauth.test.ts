// @vitest-environment node
import { KROGER_UNAVAILABLE } from "../../../../../supabase/functions/kroger/krogerClient.ts";
import {
  buildAuthorizeUrl,
  DEFAULT_REDIRECT_URIS,
  exchangeCode,
  parseRedirectUris,
  refreshUserToken,
  SIGN_IN_EXPIRED,
} from "../../../../../supabase/functions/kroger/oauth.ts";

const CREDENTIALS = { clientId: "client", clientSecret: "secret" };
const CALLBACK = "https://www.allbluemeals.com/kroger/callback";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("redirect URIs", () => {
  it("defaults to the production and local callbacks registered with Kroger", () => {
    expect(parseRedirectUris(undefined)).toBe(DEFAULT_REDIRECT_URIS);
    expect(DEFAULT_REDIRECT_URIS).toEqual([CALLBACK, "http://localhost:5173/kroger/callback"]);
  });

  it("uses the KROGER_REDIRECT_URIS secret instead when set", () => {
    expect(parseRedirectUris(" https://a.example/cb , https://b.example/cb ")).toEqual([
      "https://a.example/cb",
      "https://b.example/cb",
    ]);
  });
});

describe("buildAuthorizeUrl", () => {
  it("asks Kroger to sign the user in for cart access, with our state", () => {
    const url = new URL(buildAuthorizeUrl("client", CALLBACK, "state-123"));
    expect(`${url.origin}${url.pathname}`).toBe("https://api.kroger.com/v1/connect/oauth2/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      scope: "cart.basic:write",
      response_type: "code",
      client_id: "client",
      redirect_uri: CALLBACK,
      state: "state-123",
    });
  });
});

describe("exchangeCode", () => {
  it("exchanges the code as the app and returns the tokens", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ access_token: "access", refresh_token: "refresh", expires_in: 1800 }));

    await expect(exchangeCode(CREDENTIALS, "code-1", CALLBACK, fetchFn)).resolves.toEqual({
      accessToken: "access",
      refreshToken: "refresh",
    });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.kroger.com/v1/connect/oauth2/token");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Basic ${btoa("client:secret")}`);
    expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
      grant_type: "authorization_code",
      code: "code-1",
      redirect_uri: CALLBACK,
    });
  });

  it("says the sign-in expired when Kroger rejects the code", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ error: "invalid_grant" }, 400));
    await expect(exchangeCode(CREDENTIALS, "used", CALLBACK, fetchFn)).rejects.toMatchObject({
      message: SIGN_IN_EXPIRED,
      status: 400,
    });
  });

  it("is unavailable when Kroger answers without a refresh token", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "access" }));
    await expect(exchangeCode(CREDENTIALS, "code", CALLBACK, fetchFn)).rejects.toMatchObject({
      message: KROGER_UNAVAILABLE,
    });
  });
});

describe("refreshUserToken", () => {
  it("gets a fresh access token from the stored refresh token", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "access-2", expires_in: 1800 }));

    await expect(refreshUserToken(CREDENTIALS, "refresh-1", fetchFn)).resolves.toEqual({
      accessToken: "access-2",
      refreshToken: null,
    });
    expect(Object.fromEntries(new URLSearchParams(String(fetchFn.mock.calls[0]?.[1]?.body)))).toEqual({
      grant_type: "refresh_token",
      refresh_token: "refresh-1",
    });
  });

  it("passes on a rotated refresh token", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "a", refresh_token: "refresh-2" }));
    await expect(refreshUserToken(CREDENTIALS, "refresh-1", fetchFn)).resolves.toEqual({
      accessToken: "a",
      refreshToken: "refresh-2",
    });
  });

  it("says the sign-in expired when Kroger rejects it", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ error: "invalid_grant" }, 400));
    await expect(refreshUserToken(CREDENTIALS, "revoked", fetchFn)).rejects.toMatchObject({ message: SIGN_IN_EXPIRED });
  });
});

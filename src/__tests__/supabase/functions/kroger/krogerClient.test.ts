// @vitest-environment node
import {
  createAppTokenProvider,
  getWithAppToken,
  KROGER_BUSY,
  KROGER_UNAVAILABLE,
  KrogerError,
} from "../../../../../supabase/functions/kroger/krogerClient.ts";

const CREDENTIALS = { clientId: "client", clientSecret: "secret" };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("createAppTokenProvider", () => {
  it("asks Kroger for an app token with the client credentials", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ access_token: "tok-1", expires_in: 1800 }));
    const getAppToken = createAppTokenProvider(CREDENTIALS, fetchFn);

    await expect(getAppToken()).resolves.toBe("tok-1");

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.kroger.com/v1/connect/oauth2/token");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Basic ${btoa("client:secret")}`);
    expect(String(init?.body)).toBe("grant_type=client_credentials&scope=product.compact");
  });

  it("reuses the token until a minute before it expires", async () => {
    let time = 0;
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json({ access_token: "tok-1", expires_in: 1800 }))
      .mockResolvedValueOnce(json({ access_token: "tok-2", expires_in: 1800 }));
    const getAppToken = createAppTokenProvider(CREDENTIALS, fetchFn, () => time);

    await getAppToken();
    time = 1_739_000; // 29 minutes on: still fresh
    await expect(getAppToken()).resolves.toBe("tok-1");
    time = 1_740_001; // within the last minute: get a new one
    await expect(getAppToken()).resolves.toBe("tok-2");
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("fails with a friendly error when Kroger refuses or answers oddly", async () => {
    const refused = createAppTokenProvider(CREDENTIALS, vi.fn<typeof fetch>().mockResolvedValue(json({}, 401)));
    await expect(refused()).rejects.toMatchObject({ message: KROGER_UNAVAILABLE, status: 502, krogerStatus: 401 });

    const odd = createAppTokenProvider(CREDENTIALS, vi.fn<typeof fetch>().mockResolvedValue(json({ token: 1 })));
    await expect(odd()).rejects.toBeInstanceOf(KrogerError);
  });
});

describe("getWithAppToken", () => {
  const getAppToken = () => Promise.resolve("tok-1");

  it("sends the app token and the query", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ data: [] }));

    await expect(getWithAppToken("/locations", { "filter.limit": "10" }, getAppToken, fetchFn)).resolves.toEqual({
      data: [],
    });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.kroger.com/v1/locations?filter.limit=10");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok-1");
  });

  it("says Kroger is busy when it rate limits, and unavailable otherwise", async () => {
    const busy = vi.fn<typeof fetch>().mockResolvedValue(json({}, 429));
    await expect(getWithAppToken("/locations", {}, getAppToken, busy)).rejects.toMatchObject({
      message: KROGER_BUSY,
      status: 503,
    });

    const down = vi.fn<typeof fetch>().mockResolvedValue(json({}, 500));
    await expect(getWithAppToken("/locations", {}, getAppToken, down)).rejects.toMatchObject({
      message: KROGER_UNAVAILABLE,
      status: 502,
    });
  });
});

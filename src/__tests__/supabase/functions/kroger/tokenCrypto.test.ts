// @vitest-environment node
import { decryptToken, encryptToken, importTokenKey } from "../../../../../supabase/functions/kroger/tokenCrypto.ts";

const keyText = (fill: number) => btoa(String.fromCharCode(...new Uint8Array(32).fill(fill)));

describe("Kroger token encryption", () => {
  it("round-trips a token for the same user, with a fresh IV each time", async () => {
    const key = await importTokenKey(keyText(7));
    const first = await encryptToken(key, "refresh-123", "user-1");
    const second = await encryptToken(key, "refresh-123", "user-1");

    expect(first).toMatch(/^v1\.[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
    expect(first).not.toContain("refresh-123");
    expect(first).not.toBe(second);
    await expect(decryptToken(key, first, "user-1")).resolves.toBe("refresh-123");
  });

  it("won't decrypt for another user, with another key, or after tampering", async () => {
    const key = await importTokenKey(keyText(7));
    const stored = await encryptToken(key, "refresh-123", "user-1");

    await expect(decryptToken(key, stored, "user-2")).resolves.toBeNull();
    await expect(decryptToken(await importTokenKey(keyText(8)), stored, "user-1")).resolves.toBeNull();
    const [version, iv, ciphertext] = stored.split(".");
    const flipped = `${ciphertext.slice(0, 2)}${ciphertext[2] === "A" ? "B" : "A"}${ciphertext.slice(3)}`;
    await expect(decryptToken(key, `${version}.${iv}.${flipped}`, "user-1")).resolves.toBeNull();
    await expect(decryptToken(key, "v2.x.y", "user-1")).resolves.toBeNull();
    await expect(decryptToken(key, "garbage", "user-1")).resolves.toBeNull();
  });

  it("needs a 32-byte base64 key", async () => {
    await expect(importTokenKey(btoa("too short"))).rejects.toThrow("32 bytes");
    await expect(importTokenKey("%%%")).rejects.toThrow("base64");
  });
});

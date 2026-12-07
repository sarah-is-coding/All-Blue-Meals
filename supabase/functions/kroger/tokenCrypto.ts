// Encrypting users' Kroger refresh tokens before they're stored
// (docs/kroger-integration.md, D1): AES-256-GCM with the KROGER_TOKEN_KEY
// secret and a random IV per write. The user's id is bound in as associated
// data, so a token copied into another user's row won't decrypt.
//
// Stored form: "v1.<base64 IV>.<base64 ciphertext>". The version lets the
// format change later without guessing.
//
// No Deno globals here, so the app's tests (Vitest) can import this module.

const VERSION = "v1";
const IV_BYTES = 12;

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

/** The AES key from the base64 secret; it must be exactly 32 bytes. */
export async function importTokenKey(base64Key: string): Promise<CryptoKey> {
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = fromBase64(base64Key.trim());
  } catch {
    throw new Error("KROGER_TOKEN_KEY isn't valid base64.");
  }
  if (raw.length !== 32) throw new Error("KROGER_TOKEN_KEY must be 32 bytes.");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptToken(key: CryptoKey, token: string, userId: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) },
    key,
    new TextEncoder().encode(token)
  );
  return `${VERSION}.${toBase64(iv)}.${toBase64(new Uint8Array(ciphertext))}`;
}

/** The token, or null when the stored value is malformed, was tampered
 *  with, belongs to another user, or was encrypted with another key. */
export async function decryptToken(key: CryptoKey, stored: string, userId: string): Promise<string | null> {
  const [version, ivText, ciphertextText, extra] = stored.split(".");
  if (version !== VERSION || !ivText || !ciphertextText || extra !== undefined) return null;
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(ivText), additionalData: new TextEncoder().encode(userId) },
      key,
      fromBase64(ciphertextText)
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    return null;
  }
}

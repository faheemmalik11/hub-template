// Opens (and, since the filing-destination feature, seals) a "v2" sealed credential, the format
// the admin panel has written since each client got a key of its own (book-keeping,
// src/composition/config/tenant_keys.py). The master key (SECRET_ENCRYPTION_KEY) no longer opens
// these, only the client's key (TENANT_SECRET_KEY) does.
//
// Web Crypto only, so it runs wherever the Hub builds for.
//
// A token is "v2.<nonce>.<sealed>", both parts unpadded base64url: a 12-byte nonce, then AES-256-GCM
// ciphertext with its 16-byte tag appended. The additional data binds the value to where it is
// stored, "channel-credential/<channel_key>/<name>", so a value copied under another name or source
// does not open.
//
// The Hub still never writes a credential a person typed in: `sealForChannel` exists for exactly
// one caller, the filing-destination feature's server function, which only ever reseals a value
// already read back from this same store (another channel's own Graph credential) under a new
// channel/name pair — never a fresh secret from a form field.

const VERSION = "v2";

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function looksSealed(value: string): boolean {
  return value.startsWith(`${VERSION}.`);
}

export async function openSealed(
  token: string,
  tenantKey: string,
  channelKey: string,
  name: string,
): Promise<string> {
  const keyBytes = fromBase64Url(tenantKey.trim());
  if (keyBytes.length !== 32) throw new Error("invalid key");
  const parts = token.trim().split(".");
  if (parts.length !== 3 || parts[0] !== VERSION) throw new Error("invalid token");

  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [
    "decrypt",
  ]);
  const plain = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: fromBase64Url(parts[1]),
      additionalData: new TextEncoder().encode(`channel-credential/${channelKey}/${name}`),
    },
    key,
    fromBase64Url(parts[2]),
  );
  return new TextDecoder().decode(plain);
}

/** The exact reverse of `openSealed`: what a value sealed this way and opened by it round-trips to. */
export async function sealForChannel(
  value: string,
  tenantKey: string,
  channelKey: string,
  name: string,
): Promise<string> {
  const keyBytes = fromBase64Url(tenantKey.trim());
  if (keyBytes.length !== 32) throw new Error("invalid key");

  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [
    "encrypt",
  ]);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: nonce,
      additionalData: new TextEncoder().encode(`channel-credential/${channelKey}/${name}`),
    },
    key,
    new TextEncoder().encode(value),
  );
  return `${VERSION}.${toBase64Url(nonce)}.${toBase64Url(new Uint8Array(sealed))}`;
}

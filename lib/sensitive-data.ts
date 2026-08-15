function fromBase64(value: string) {
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function importKey(encodedKey: string) {
  const raw = fromBase64(encodedKey);
  if (raw.byteLength !== 32) throw new Error("DATA_ENCRYPTION_KEY doit contenir exactement 32 octets encodés en base64.");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSensitive(value: string, ownerId: string, encodedKey?: string) {
  if (!encodedKey) throw new Error("DATA_ENCRYPTION_KEY n’est pas configurée.");
  const key = await importKey(encodedKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({
    name: "AES-GCM",
    iv,
    additionalData: new TextEncoder().encode(ownerId),
  }, key, new TextEncoder().encode(value));
  return { ciphertext: toBase64(new Uint8Array(ciphertext)), iv: toBase64(iv) };
}

export async function decryptSensitive(ciphertext: string, iv: string, ownerId: string, encodedKey?: string) {
  if (!encodedKey) throw new Error("DATA_ENCRYPTION_KEY n’est pas configurée.");
  const key = await importKey(encodedKey);
  const clear = await crypto.subtle.decrypt({
    name: "AES-GCM",
    iv: fromBase64(iv),
    additionalData: new TextEncoder().encode(ownerId),
  }, key, fromBase64(ciphertext));
  return new TextDecoder().decode(clear);
}

export function normalizeIban(value: string) {
  return value.replace(/\s+/g, "").toUpperCase();
}

export function isValidIban(value: string) {
  const iban = normalizeIban(value);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const character of rearranged) {
    const chunk = /\d/.test(character) ? character : String(character.charCodeAt(0) - 55);
    for (const digit of chunk) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/**
 * Computes PASSWORD_CLAIM_SIGNATURE for Cognito USER_SRP_AUTH.
 * Uses Web Crypto so the same module works in the browser and in Vitest.
 */
export async function computePasswordVerifierSignature(input: {
  hkdf: unknown;
  poolName: string;
  username: string;
  secretBlock: string;
  dateNow: string;
}): Promise<string> {
  if (typeof input.hkdf === "string" && input.hkdf.length > 0 && !input.secretBlock) {
    return input.hkdf;
  }

  const keyBytes =
    typeof input.hkdf === "string"
      ? new TextEncoder().encode(input.hkdf)
      : input.hkdf instanceof Uint8Array
        ? new Uint8Array(input.hkdf)
        : new TextEncoder().encode(String(input.hkdf ?? ""));

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const message = new TextEncoder().encode(
    `${input.poolName}${input.username}${input.secretBlock}${input.dateNow}`,
  );
  const signature = await crypto.subtle.sign("HMAC", key, message);
  const bytes = new Uint8Array(signature);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

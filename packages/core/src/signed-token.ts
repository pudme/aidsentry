import { createHmac, timingSafeEqual } from "node:crypto";

function b64url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function fromB64url(input: string): Buffer {
  return Buffer.from(input, "base64url");
}

export function signPayload(payload: string, secret: string): string {
  const body = b64url(payload);
  const sig = createHmac("sha256", secret).update(body).digest();
  return `${body}.${b64url(sig)}`;
}

export function verifySignedPayload(token: string, secret: string): string | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  let actual: Buffer;
  try {
    actual = fromB64url(sig);
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  try {
    return fromB64url(body).toString("utf8");
  } catch {
    return null;
  }
}

export function createUnsubscribeToken(email: string, secret: string): string {
  return signPayload(
    JSON.stringify({ email: email.toLowerCase(), purpose: "unsubscribe" }),
    secret,
  );
}

export function parseUnsubscribeToken(token: string, secret: string): string | null {
  const raw = verifySignedPayload(token, secret);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { email?: string; purpose?: string };
    if (parsed.purpose !== "unsubscribe" || !parsed.email) return null;
    return parsed.email.toLowerCase();
  } catch {
    return null;
  }
}

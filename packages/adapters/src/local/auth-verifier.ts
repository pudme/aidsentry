import { createHmac, timingSafeEqual } from "node:crypto";
import {
  AppError,
  AuthClaimsSchema,
  type AuthVerifier,
  type Role,
  type VerifiedIdentity,
} from "@aidsentry/core";

export interface LocalTokenPayload {
  userId: string;
  orgId: string;
  role: Role;
  email: string;
  exp: number;
}

function b64url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function fromB64url(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return Buffer.from(padded, "base64");
}

export class LocalAuthVerifier implements AuthVerifier {
  constructor(private readonly secret: string) {}

  issueAccessToken(claims: Omit<LocalTokenPayload, "exp">, ttlSeconds = 3600): string {
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = b64url(
      JSON.stringify({
        ...claims,
        exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      } satisfies LocalTokenPayload),
    );
    const sig = createHmac("sha256", this.secret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    return `${header}.${payload}.${sig}`;
  }

  async verifyAccessToken(token: string): Promise<VerifiedIdentity> {
    const parts = token.split(".");
    if (parts.length !== 3) {
      throw new AppError("UNAUTHORIZED", "Invalid token", 401);
    }
    const [header, payload, signature] = parts;
    if (!header || !payload || !signature) {
      throw new AppError("UNAUTHORIZED", "Invalid token", 401);
    }
    const expected = createHmac("sha256", this.secret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError("UNAUTHORIZED", "Invalid token signature", 401);
    }
    let parsed: LocalTokenPayload;
    try {
      parsed = JSON.parse(fromB64url(payload).toString("utf8")) as LocalTokenPayload;
    } catch {
      throw new AppError("UNAUTHORIZED", "Invalid token payload", 401);
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      throw new AppError("UNAUTHORIZED", "Token expired", 401);
    }
    return AuthClaimsSchema.parse({
      userId: parsed.userId,
      orgId: parsed.orgId,
      role: parsed.role,
      email: parsed.email,
    });
  }
}

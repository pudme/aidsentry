import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { AppError } from "./errors.js";
import type { Clock, Db } from "./ports/index.js";
import { OrgService } from "./org-service.js";
import type { AuthClaims, Role } from "./types.js";
import { AuthClaimsSchema, RoleSchema } from "./types.js";

export interface LocalAuthUserRecord {
  userId: string;
  email: string;
  name: string;
  orgId: string;
  role: Role;
  passwordHash: string;
  mfaEnabled: boolean;
  mfaSecret?: string;
  createdAt: string;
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

function hashPassword(secret: string, password: string): string {
  return createHmac("sha256", secret).update(password).digest("hex");
}

export class LocalAuthService {
  constructor(
    private readonly db: Db,
    private readonly clock: Clock,
    private readonly jwtSecret: string,
    private readonly orgService: OrgService,
  ) {}

  issueAccessToken(claims: AuthClaims, ttlSeconds = 3600): string {
    const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = b64url(
      JSON.stringify({
        ...claims,
        exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      }),
    );
    const sig = createHmac("sha256", this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    return `${header}.${payload}.${sig}`;
  }

  verifyAccessToken(token: string): AuthClaims {
    const parts = token.split(".");
    if (parts.length !== 3) {
      throw new AppError("UNAUTHORIZED", "Invalid token", 401);
    }
    const [header, payload, signature] = parts;
    if (!header || !payload || !signature) {
      throw new AppError("UNAUTHORIZED", "Invalid token", 401);
    }
    const expected = createHmac("sha256", this.jwtSecret)
      .update(`${header}.${payload}`)
      .digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new AppError("UNAUTHORIZED", "Invalid token signature", 401);
    }
    let parsed: AuthClaims & { exp: number };
    try {
      parsed = JSON.parse(fromB64url(payload).toString("utf8")) as AuthClaims & { exp: number };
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

  async signUp(input: {
    email: string;
    password: string;
    name: string;
    orgName: string;
  }): Promise<{ userId: string; orgId: string; mfaRequired: true; setupToken: string }> {
    if (input.password.length < 12) {
      throw new AppError("VALIDATION", "Password must be at least 12 characters", 400);
    }
    const email = input.email.toLowerCase();
    const existing = await this.db.queryGsi1({ pk: `AUTH_EMAIL#${email}`, limit: 1 });
    if (existing.items.length > 0) {
      throw new AppError("CONFLICT", "An account with this email already exists", 409);
    }

    const userId = `user_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const { org, user } = await this.orgService.createOrgWithOwner({
      orgName: input.orgName,
      owner: { userId, email, name: input.name },
    });

    const passwordHash = hashPassword(this.jwtSecret, input.password);
    await this.db.put({
      item: {
        PK: `AUTH#${userId}`,
        SK: "PROFILE",
        GSI1PK: `AUTH_EMAIL#${email}`,
        GSI1SK: userId,
        entityType: "AuthUser",
        userId,
        email,
        name: input.name,
        orgId: org.orgId,
        role: user.role,
        passwordHash,
        mfaEnabled: false,
        createdAt: this.clock.isoNow(),
      },
    });

    const setupToken = this.issueAccessToken(
      { userId, orgId: org.orgId, role: "owner", email },
      60 * 30,
    );

    return { userId, orgId: org.orgId, mfaRequired: true, setupToken };
  }

  async setupMfa(accessToken: string): Promise<{ secret: string; otpauthUrl: string }> {
    const claims = this.verifyAccessToken(accessToken);
    const auth = await this.getAuthProfile(claims.userId);
    const secret = `LOCAL${randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}`;
    await this.db.put({
      item: {
        ...auth,
        PK: `AUTH#${claims.userId}`,
        SK: "PROFILE",
        GSI1PK: `AUTH_EMAIL#${auth.email}`,
        GSI1SK: claims.userId,
        entityType: "AuthUser",
        mfaSecret: secret,
        mfaEnabled: false,
      },
    });
    return {
      secret,
      otpauthUrl: `otpauth://totp/AidSentry:${auth.email}?secret=${secret}&issuer=AidSentry`,
    };
  }

  async confirmMfa(accessToken: string, code: string): Promise<{ accessToken: string }> {
    const claims = this.verifyAccessToken(accessToken);
    const auth = await this.getAuthProfile(claims.userId);
    if (!auth.mfaSecret) {
      throw new AppError("VALIDATION", "MFA is not set up yet", 400);
    }
    if (!/^\d{6}$/.test(code)) {
      throw new AppError("VALIDATION", "Enter the 6-digit code from your authenticator app", 400);
    }
    // Local fake MFA: any 6-digit code confirms enrollment / login challenge.
    await this.db.put({
      item: {
        ...auth,
        PK: `AUTH#${claims.userId}`,
        SK: "PROFILE",
        GSI1PK: `AUTH_EMAIL#${auth.email}`,
        GSI1SK: claims.userId,
        entityType: "AuthUser",
        mfaEnabled: true,
      },
    });
    return {
      accessToken: this.issueAccessToken({
        userId: claims.userId,
        orgId: claims.orgId,
        role: RoleSchema.parse(auth.role),
        email: auth.email,
      }),
    };
  }

  async signIn(input: {
    email: string;
    password: string;
  }): Promise<
    | { status: "mfa_required"; challengeToken: string }
    | { status: "mfa_setup_required"; setupToken: string }
    | { status: "authenticated"; accessToken: string }
  > {
    const email = input.email.toLowerCase();
    const found = await this.db.queryGsi1({ pk: `AUTH_EMAIL#${email}`, limit: 1 });
    const item = found.items[0];
    if (!item) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password", 401);
    }
    const auth = item as unknown as LocalAuthUserRecord;
    const expected = hashPassword(this.jwtSecret, input.password);
    if (auth.passwordHash !== expected) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password", 401);
    }
    const claims: AuthClaims = {
      userId: auth.userId,
      orgId: auth.orgId,
      role: RoleSchema.parse(auth.role),
      email: auth.email,
    };
    if (!auth.mfaEnabled) {
      return { status: "mfa_setup_required", setupToken: this.issueAccessToken(claims, 60 * 30) };
    }
    return { status: "mfa_required", challengeToken: this.issueAccessToken(claims, 60 * 10) };
  }

  async forgotPassword(
    emailRaw: string,
    mailerSend: (msg: { to: string; subject: string; text: string }) => Promise<void>,
  ): Promise<void> {
    const email = emailRaw.toLowerCase();
    const found = await this.db.queryGsi1({ pk: `AUTH_EMAIL#${email}`, limit: 1 });
    // Always succeed to avoid account enumeration.
    if (found.items[0]) {
      const code = "123456";
      await this.db.put({
        item: {
          PK: `AUTH_RESET#${email}`,
          SK: "CODE",
          entityType: "PasswordReset",
          email,
          code,
          createdAt: this.clock.isoNow(),
        },
      });
      await mailerSend({
        to: email,
        subject: "Reset your AidSentry password",
        text: `Your local reset code is ${code}. It is only valid in local mode.`,
      });
    }
  }

  async confirmForgotPassword(input: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<void> {
    if (input.newPassword.length < 12) {
      throw new AppError("VALIDATION", "Password must be at least 12 characters", 400);
    }
    const email = input.email.toLowerCase();
    const reset = await this.db.get(`AUTH_RESET#${email}`, "CODE");
    if (!reset || reset.code !== input.code) {
      throw new AppError("VALIDATION", "Invalid or expired reset code", 400);
    }
    const found = await this.db.queryGsi1({ pk: `AUTH_EMAIL#${email}`, limit: 1 });
    const item = found.items[0];
    if (!item) {
      throw new AppError("NOT_FOUND", "Account not found", 404);
    }
    const auth = item as unknown as LocalAuthUserRecord;
    await this.db.put({
      item: {
        ...auth,
        PK: `AUTH#${auth.userId}`,
        SK: "PROFILE",
        GSI1PK: `AUTH_EMAIL#${email}`,
        GSI1SK: auth.userId,
        entityType: "AuthUser",
        passwordHash: hashPassword(this.jwtSecret, input.newPassword),
      },
    });
    await this.db.delete(`AUTH_RESET#${email}`, "CODE");
  }

  private async getAuthProfile(userId: string): Promise<LocalAuthUserRecord> {
    const item = await this.db.get(`AUTH#${userId}`, "PROFILE");
    if (!item) {
      throw new AppError("NOT_FOUND", "Auth profile not found", 404);
    }
    return item as unknown as LocalAuthUserRecord;
  }
}

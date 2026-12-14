import { createRemoteJWKSet, jwtVerify } from "jose";
import {
  AppError,
  VerifiedIdentitySchema,
  type AuthVerifier,
  type VerifiedIdentity,
} from "@aidsentry/core";

export interface AwsCognitoAuthVerifierOptions {
  userPoolId: string;
  clientId: string;
  region?: string;
}

/**
 * Verifies Cognito access/ID tokens using the pool JWKS.
 * orgId/role are optional until post-confirmation / bootstrap attaches them.
 */
export class AwsCognitoAuthVerifier implements AuthVerifier {
  private readonly issuer: string;
  private readonly jwks: ReturnType<typeof createRemoteJWKSet>;
  private readonly clientId: string;

  constructor(options: AwsCognitoAuthVerifierOptions) {
    const region = options.region ?? "us-east-1";
    this.issuer = `https://cognito-idp.${region}.amazonaws.com/${options.userPoolId}`;
    this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
    this.clientId = options.clientId;
  }

  async verifyAccessToken(token: string): Promise<VerifiedIdentity> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
      });
      const clientId =
        (typeof payload.client_id === "string" ? payload.client_id : undefined) ??
        (typeof payload.aud === "string" ? payload.aud : undefined);
      if (clientId && clientId !== this.clientId) {
        throw new AppError("UNAUTHORIZED", "Invalid access token audience", 401);
      }

      const orgIdRaw = payload["custom:orgId"] ?? payload.orgId;
      const roleRaw = payload["custom:role"] ?? payload.role;
      const email = payload.email;
      const userId = payload.sub;
      return VerifiedIdentitySchema.parse({
        userId,
        email,
        orgId: typeof orgIdRaw === "string" && orgIdRaw.length > 0 ? orgIdRaw : undefined,
        role: typeof roleRaw === "string" && roleRaw.length > 0 ? roleRaw : undefined,
      });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError("UNAUTHORIZED", "Invalid access token", 401);
    }
  }
}

/**
 * Prefer API Gateway JWT authorizer claims when present (HTTP API JWT authorizer).
 * Falls back to JWKS verification of the bearer token.
 */
export class ApiGatewayJwtClaimsVerifier implements AuthVerifier {
  constructor(
    private readonly fallback: AuthVerifier,
    private readonly getAuthorizerClaims: () => Record<string, string> | undefined,
  ) {}

  async verifyAccessToken(token: string): Promise<VerifiedIdentity> {
    const claims = this.getAuthorizerClaims();
    if (claims?.sub) {
      const orgId = claims["custom:orgId"] ?? claims.orgId;
      const role = claims["custom:role"] ?? claims.role;
      return VerifiedIdentitySchema.parse({
        userId: claims.sub,
        email: claims.email ?? `${claims.sub}@users.invalid`,
        orgId: orgId && orgId.length > 0 ? orgId : undefined,
        role: role && role.length > 0 ? role : undefined,
      });
    }
    return this.fallback.verifyAccessToken(token);
  }
}

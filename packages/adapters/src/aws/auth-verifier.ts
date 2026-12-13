import { createRemoteJWKSet, jwtVerify } from "jose";
import { AppError, AuthClaimsSchema, type AuthClaims, type AuthVerifier } from "@aidsentry/core";

export interface AwsCognitoAuthVerifierOptions {
  userPoolId: string;
  clientId: string;
  region?: string;
}

/**
 * Verifies Cognito access tokens using the pool JWKS.
 * Expects custom:orgId and custom:role (or cognito:groups) claims from pre-token-generation.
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

  async verifyAccessToken(token: string): Promise<AuthClaims> {
    try {
      const { payload } = await jwtVerify(token, this.jwks, {
        issuer: this.issuer,
        audience: this.clientId,
      });
      const orgId = payload["custom:orgId"];
      const role = payload["custom:role"];
      const email = payload.email;
      const userId = payload.sub;
      return AuthClaimsSchema.parse({
        userId,
        orgId,
        role,
        email,
      });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError("UNAUTHORIZED", "Invalid access token", 401);
    }
  }
}

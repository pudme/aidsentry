import { describe, expect, it } from "vitest";
import type { AuthVerifier } from "@aidsentry/core";
import { ApiGatewayJwtClaimsVerifier } from "./auth-verifier.js";

const unusedFallback: AuthVerifier = {
  verifyAccessToken: async () => {
    throw new Error("fallback should not be called");
  },
};

describe("ApiGatewayJwtClaimsVerifier", () => {
  it("rejects authorizer claims without an email (no invented placeholder)", async () => {
    const verifier = new ApiGatewayJwtClaimsVerifier(unusedFallback, () => ({
      sub: "user-1",
      token_use: "access",
      orgId: "org_1",
      role: "owner",
    }));
    await expect(verifier.verifyAccessToken("t")).rejects.toMatchObject({ status: 401 });
  });

  it("treats email on an access token as verified (pre-token only adds it when verified)", async () => {
    const verifier = new ApiGatewayJwtClaimsVerifier(unusedFallback, () => ({
      sub: "user-1",
      token_use: "access",
      email: "owner@school.test",
    }));
    await expect(verifier.verifyAccessToken("t")).resolves.toMatchObject({
      email: "owner@school.test",
      emailVerified: true,
    });
  });

  it("marks an ID token with email_verified=false as unverified", async () => {
    const verifier = new ApiGatewayJwtClaimsVerifier(unusedFallback, () => ({
      sub: "user-1",
      token_use: "id",
      email: "owner@school.test",
      email_verified: "false",
    }));
    await expect(verifier.verifyAccessToken("t")).resolves.toMatchObject({
      emailVerified: false,
    });
  });
});

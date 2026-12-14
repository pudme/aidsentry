import { describe, expect, it } from "vitest";
import { applyPreTokenClaims, type PreTokenGenerationV2Event } from "./pre-token-generation.js";

function baseEvent(attrs: Record<string, string | undefined>): PreTokenGenerationV2Event {
  return {
    version: "2",
    triggerSource: "TokenGeneration_Authentication",
    request: { userAttributes: attrs },
    response: {},
  };
}

describe("pre-token-generation V2", () => {
  it("emits org/role on access and id token generations when orgId is set", () => {
    const result = applyPreTokenClaims(
      baseEvent({ "custom:orgId": "org_abc", "custom:role": "owner" }),
    );
    const expected = {
      "custom:orgId": "org_abc",
      "custom:role": "owner",
      orgId: "org_abc",
      role: "owner",
    };
    expect(
      result.response.claimsAndScopeOverrideDetails?.accessTokenGeneration?.claimsToAddOrOverride,
    ).toEqual(expected);
    expect(
      result.response.claimsAndScopeOverrideDetails?.idTokenGeneration?.claimsToAddOrOverride,
    ).toEqual(expected);
  });

  it("emits no org/role claims when orgId is missing (no contributor default)", () => {
    const result = applyPreTokenClaims(baseEvent({ "custom:role": "contributor" }));
    expect(
      result.response.claimsAndScopeOverrideDetails?.accessTokenGeneration?.claimsToAddOrOverride,
    ).toEqual({});
    expect(
      result.response.claimsAndScopeOverrideDetails?.accessTokenGeneration?.claimsToSuppress,
    ).toEqual(expect.arrayContaining(["custom:orgId", "custom:role", "orgId", "role"]));
    expect(
      result.response.claimsAndScopeOverrideDetails?.idTokenGeneration?.claimsToAddOrOverride,
    ).toEqual({});
  });

  it("adds email to the access token only when email_verified is true", () => {
    const verified = applyPreTokenClaims(
      baseEvent({
        "custom:orgId": "org_abc",
        "custom:role": "owner",
        email: "Owner@School.edu",
        email_verified: "true",
      }),
    );
    expect(
      verified.response.claimsAndScopeOverrideDetails?.accessTokenGeneration?.claimsToAddOrOverride,
    ).toMatchObject({ email: "owner@school.edu", orgId: "org_abc" });

    const unverified = applyPreTokenClaims(
      baseEvent({
        "custom:orgId": "org_abc",
        "custom:role": "owner",
        email: "owner@school.edu",
        email_verified: "false",
      }),
    );
    expect(
      unverified.response.claimsAndScopeOverrideDetails?.accessTokenGeneration
        ?.claimsToAddOrOverride,
    ).not.toHaveProperty("email");
  });

  it("adds verified email before bootstrap (no orgId yet)", () => {
    const result = applyPreTokenClaims(
      baseEvent({ email: "new@school.edu", email_verified: "true" }),
    );
    expect(
      result.response.claimsAndScopeOverrideDetails?.accessTokenGeneration?.claimsToAddOrOverride,
    ).toEqual({ email: "new@school.edu" });
  });
});

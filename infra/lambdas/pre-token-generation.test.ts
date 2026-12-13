import { describe, expect, it } from "vitest";
import { applyPreTokenClaims, type PreTokenGenerationEvent } from "./pre-token-generation.js";

function baseEvent(attrs: Record<string, string | undefined>): PreTokenGenerationEvent {
  return {
    request: { userAttributes: attrs },
    response: {},
  };
}

describe("pre-token-generation", () => {
  it("emits org and role claims when custom:orgId is set", () => {
    const result = applyPreTokenClaims(
      baseEvent({ "custom:orgId": "org_abc", "custom:role": "owner" }),
    );
    expect(result.response.claimsOverrideDetails?.claimsToAddOrOverride).toEqual({
      "custom:orgId": "org_abc",
      "custom:role": "owner",
      orgId: "org_abc",
      role: "owner",
    });
  });

  it("emits no org/role claims when orgId is missing (no contributor default)", () => {
    const result = applyPreTokenClaims(baseEvent({ "custom:role": "contributor" }));
    expect(result.response.claimsOverrideDetails?.claimsToAddOrOverride).toEqual({});
    expect(result.response.claimsOverrideDetails?.claimsToSuppress).toEqual(
      expect.arrayContaining(["custom:orgId", "custom:role", "orgId", "role"]),
    );
  });
});

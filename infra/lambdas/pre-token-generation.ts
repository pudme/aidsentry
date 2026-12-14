export interface PreTokenGenerationV2Event {
  version?: string;
  triggerSource?: string;
  request: { userAttributes: Record<string, string | undefined> };
  response: {
    claimsAndScopeOverrideDetails?: {
      accessTokenGeneration?: {
        claimsToAddOrOverride?: Record<string, string>;
        claimsToSuppress?: string[];
      };
      idTokenGeneration?: {
        claimsToAddOrOverride?: Record<string, string>;
        claimsToSuppress?: string[];
      };
    };
  };
}

/**
 * Cognito Pre Token Generation V2_0 trigger.
 * Writes orgId/role onto both access and ID tokens when custom:orgId is present.
 * Never defaults role to contributor when org is missing.
 * Adds `email` to the access token only when Cognito marks the email verified, so on an access
 * token the claim's presence means "verified". The API rejects tokens without it.
 */
export function applyPreTokenClaims(event: PreTokenGenerationV2Event): PreTokenGenerationV2Event {
  const attrs = event.request.userAttributes;
  const orgId = attrs["custom:orgId"]?.trim();
  const role = attrs["custom:role"]?.trim();
  const email = attrs.email?.trim().toLowerCase();
  const emailClaims: Record<string, string> =
    attrs.email_verified === "true" && email ? { email } : {};

  if (!orgId) {
    const suppress = ["custom:orgId", "custom:role", "orgId", "role"];
    event.response = {
      claimsAndScopeOverrideDetails: {
        accessTokenGeneration: {
          claimsToAddOrOverride: { ...emailClaims },
          claimsToSuppress: suppress,
        },
        idTokenGeneration: {
          claimsToAddOrOverride: {},
          claimsToSuppress: suppress,
        },
      },
    };
    return event;
  }

  const orgClaims: Record<string, string> = {
    "custom:orgId": orgId,
    orgId,
    ...(role ? { "custom:role": role, role } : {}),
  };

  event.response = {
    claimsAndScopeOverrideDetails: {
      accessTokenGeneration: { claimsToAddOrOverride: { ...orgClaims, ...emailClaims } },
      idTokenGeneration: { claimsToAddOrOverride: orgClaims },
    },
  };
  return event;
}

export const handler = async (
  event: PreTokenGenerationV2Event,
): Promise<PreTokenGenerationV2Event> => {
  return applyPreTokenClaims(event);
};

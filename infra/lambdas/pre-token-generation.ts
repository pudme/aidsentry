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
 */
export function applyPreTokenClaims(event: PreTokenGenerationV2Event): PreTokenGenerationV2Event {
  const orgId = event.request.userAttributes["custom:orgId"]?.trim();
  const role = event.request.userAttributes["custom:role"]?.trim();

  if (!orgId) {
    const suppress = ["custom:orgId", "custom:role", "orgId", "role"];
    event.response = {
      claimsAndScopeOverrideDetails: {
        accessTokenGeneration: {
          claimsToAddOrOverride: {},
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

  const claimsToAddOrOverride: Record<string, string> = {
    "custom:orgId": orgId,
    orgId,
    ...(role ? { "custom:role": role, role } : {}),
  };

  event.response = {
    claimsAndScopeOverrideDetails: {
      accessTokenGeneration: { claimsToAddOrOverride },
      idTokenGeneration: { claimsToAddOrOverride },
    },
  };
  return event;
}

export const handler = async (
  event: PreTokenGenerationV2Event,
): Promise<PreTokenGenerationV2Event> => {
  return applyPreTokenClaims(event);
};

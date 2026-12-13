export interface PreTokenGenerationEvent {
  request: { userAttributes: Record<string, string | undefined> };
  response: {
    claimsOverrideDetails?: {
      claimsToAddOrOverride?: Record<string, string>;
      claimsToSuppress?: string[];
    };
  };
}

/**
 * Cognito Pre Token Generation trigger.
 * Copies custom:orgId and custom:role into token claims only when orgId is present.
 * Never defaults role to contributor when org is missing.
 */
export function applyPreTokenClaims(event: PreTokenGenerationEvent): PreTokenGenerationEvent {
  const orgId = event.request.userAttributes["custom:orgId"]?.trim();
  const role = event.request.userAttributes["custom:role"]?.trim();

  if (!orgId) {
    event.response = {
      claimsOverrideDetails: {
        claimsToAddOrOverride: {},
        claimsToSuppress: ["custom:orgId", "custom:role", "orgId", "role"],
      },
    };
    return event;
  }

  event.response = {
    claimsOverrideDetails: {
      claimsToAddOrOverride: {
        "custom:orgId": orgId,
        ...(role ? { "custom:role": role, role } : {}),
        orgId,
      },
    },
  };
  return event;
}

export const handler = async (event: PreTokenGenerationEvent): Promise<PreTokenGenerationEvent> => {
  return applyPreTokenClaims(event);
};

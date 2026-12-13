/**
 * Cognito Pre Token Generation trigger.
 * Copies custom:orgId and custom:role into ID/access token claims.
 * Never trusts client-writable attributes for authorization.
 */
export const handler = async (event: {
  request: { userAttributes: Record<string, string | undefined> };
  response: {
    claimsOverrideDetails?: {
      claimsToAddOrOverride?: Record<string, string>;
    };
  };
}) => {
  const orgId = event.request.userAttributes["custom:orgId"] ?? "";
  const role = event.request.userAttributes["custom:role"] ?? "contributor";
  event.response = {
    claimsOverrideDetails: {
      claimsToAddOrOverride: {
        "custom:orgId": orgId,
        "custom:role": role,
        orgId,
        role,
      },
    },
  };
  return event;
};

import {
  AwsDynamoDb,
  AwsSesMailer,
  AwsSystemClock,
  AwsUserDirectory,
} from "@aidsentry/adapters/aws";
import { OrgService } from "@aidsentry/core";

export interface PostConfirmationEvent {
  triggerSource: string;
  userPoolId: string;
  userName: string;
  request: {
    userAttributes: Record<string, string | undefined>;
    clientMetadata?: Record<string, string | undefined>;
  };
  response: Record<string, unknown>;
}

/**
 * Cognito PostConfirmation trigger: create Org (user = owner) and attach custom claims + group.
 */
export async function handlePostConfirmation(
  event: PostConfirmationEvent,
): Promise<PostConfirmationEvent> {
  if (event.triggerSource !== "PostConfirmation_ConfirmSignUp") {
    return event;
  }

  const existingOrgId = event.request.userAttributes["custom:orgId"];
  if (existingOrgId) {
    return event;
  }

  const email = event.request.userAttributes.email;
  if (!email) {
    throw new Error("PostConfirmation requires email attribute");
  }

  const region = process.env.AWS_REGION ?? "us-east-1";
  const tableName = process.env.TABLE_NAME;
  const userPoolId = event.userPoolId || process.env.USER_POOL_ID;
  if (!tableName || !userPoolId) {
    throw new Error("TABLE_NAME and userPoolId are required");
  }

  const orgName =
    event.request.clientMetadata?.orgName?.trim() ||
    event.request.userAttributes.name?.trim() ||
    `${email.split("@")[0]}'s school`;
  const name = event.request.userAttributes.name?.trim() || email.split("@")[0] || "Owner";

  const db = new AwsDynamoDb({ tableName, region });
  const clock = new AwsSystemClock();
  const mailer = new AwsSesMailer({
    defaultFrom: process.env.FROM_EMAIL ?? "noreply@example.com",
    region,
  });
  const userDirectory = new AwsUserDirectory({ userPoolId, region });
  const orgService = new OrgService(
    db,
    mailer,
    clock,
    process.env.APP_URL ?? "https://example.com",
    userDirectory,
  );

  await orgService.bootstrapOrgForUser({
    userId: event.userName,
    email,
    name,
    orgName,
  });

  return event;
}

export const handler = async (event: PostConfirmationEvent): Promise<PostConfirmationEvent> => {
  return handlePostConfirmation(event);
};

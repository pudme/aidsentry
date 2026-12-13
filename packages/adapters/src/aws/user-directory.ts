import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminGetUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import {
  AppError,
  RoleSchema,
  type DirectoryOrgMembership,
  type InviteDirectoryUserInput,
  type InviteDirectoryUserResult,
  type SetUserOrgClaimsInput,
  type UserDirectory,
  type Role,
} from "@aidsentry/core";

export interface AwsUserDirectoryOptions {
  userPoolId: string;
  client?: CognitoIdentityProviderClient;
  region?: string;
}

export class AwsUserDirectory implements UserDirectory {
  private readonly client: CognitoIdentityProviderClient;
  private readonly userPoolId: string;

  constructor(options: AwsUserDirectoryOptions) {
    this.userPoolId = options.userPoolId;
    this.client =
      options.client ??
      new CognitoIdentityProviderClient({ region: options.region ?? "us-east-1" });
  }

  async inviteUser(input: InviteDirectoryUserInput): Promise<InviteDirectoryUserResult> {
    try {
      const result = await this.client.send(
        new AdminCreateUserCommand({
          UserPoolId: this.userPoolId,
          Username: input.email.toLowerCase(),
          TemporaryPassword: undefined,
          UserAttributes: [
            { Name: "email", Value: input.email.toLowerCase() },
            { Name: "email_verified", Value: "true" },
            { Name: "name", Value: input.name },
            { Name: "custom:orgId", Value: input.orgId },
            { Name: "custom:role", Value: input.role },
          ],
          DesiredDeliveryMediums: ["EMAIL"],
        }),
      );
      const userId = result.User?.Username;
      if (!userId) {
        throw new AppError("INTERNAL", "Cognito did not return a user id", 500);
      }
      await this.addUserToGroup({ userId, group: input.role });
      return { userId };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("INTERNAL", "Failed to invite user in Cognito", 500);
    }
  }

  async setUserOrgClaims(input: SetUserOrgClaimsInput): Promise<void> {
    await this.client.send(
      new AdminUpdateUserAttributesCommand({
        UserPoolId: this.userPoolId,
        Username: input.userId,
        UserAttributes: [
          { Name: "custom:orgId", Value: input.orgId },
          { Name: "custom:role", Value: input.role },
        ],
      }),
    );
  }

  async addUserToGroup(input: { userId: string; group: Role }): Promise<void> {
    await this.client.send(
      new AdminAddUserToGroupCommand({
        UserPoolId: this.userPoolId,
        Username: input.userId,
        GroupName: input.group,
      }),
    );
  }

  async getUserOrgClaims(userId: string): Promise<DirectoryOrgMembership | null> {
    try {
      const result = await this.client.send(
        new AdminGetUserCommand({
          UserPoolId: this.userPoolId,
          Username: userId,
        }),
      );
      const attrs = Object.fromEntries(
        (result.UserAttributes ?? [])
          .filter(
            (attr): attr is { Name: string; Value: string } =>
              Boolean(attr.Name) && Boolean(attr.Value),
          )
          .map((attr) => [attr.Name, attr.Value]),
      );
      const orgId = attrs["custom:orgId"]?.trim();
      const roleRaw = attrs["custom:role"]?.trim();
      if (!orgId || !roleRaw) {
        return null;
      }
      return { orgId, role: RoleSchema.parse(roleRaw) };
    } catch {
      return null;
    }
  }
}

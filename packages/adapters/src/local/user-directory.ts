import { randomUUID } from "node:crypto";
import type {
  Db,
  InviteDirectoryUserInput,
  InviteDirectoryUserResult,
  SetUserOrgClaimsInput,
  UserDirectory,
  Role,
} from "@aidsentry/core";

/**
 * Local directory: records invited Cognito-like users in the DB for tests.
 * Does not send Cognito Admin API calls.
 */
export class LocalUserDirectory implements UserDirectory {
  constructor(private readonly db: Db) {}

  async inviteUser(input: InviteDirectoryUserInput): Promise<InviteDirectoryUserResult> {
    const userId = `user_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    await this.db.put({
      item: {
        PK: `DIR#${input.orgId}`,
        SK: `USER#${userId}`,
        entityType: "DirectoryInvite",
        userId,
        email: input.email.toLowerCase(),
        name: input.name,
        orgId: input.orgId,
        role: input.role,
      },
    });
    return { userId };
  }

  async setUserOrgClaims(input: SetUserOrgClaimsInput): Promise<void> {
    await this.db.put({
      item: {
        PK: `DIR_CLAIMS#${input.userId}`,
        SK: "META",
        entityType: "DirectoryClaims",
        userId: input.userId,
        orgId: input.orgId,
        role: input.role,
      },
    });
  }

  async addUserToGroup(input: { userId: string; group: Role }): Promise<void> {
    await this.db.put({
      item: {
        PK: `DIR_GROUP#${input.userId}`,
        SK: input.group,
        entityType: "DirectoryGroup",
        userId: input.userId,
        group: input.group,
      },
    });
  }
}

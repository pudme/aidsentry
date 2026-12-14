import type { Role } from "../types.js";

export interface InviteDirectoryUserInput {
  email: string;
  name: string;
  role: Role;
  orgId: string;
}

export interface InviteDirectoryUserResult {
  userId: string;
}

export interface SetUserOrgClaimsInput {
  userId: string;
  orgId: string;
  role: Role;
}

export interface DirectoryOrgMembership {
  orgId: string;
  role: Role;
}

/**
 * Trusted directory operations (Cognito Admin APIs in AWS; local store in local mode).
 * Used for invites and for attaching orgId/role after signup.
 */
export interface UserDirectory {
  inviteUser(input: InviteDirectoryUserInput): Promise<InviteDirectoryUserResult>;
  setUserOrgClaims(input: SetUserOrgClaimsInput): Promise<void>;
  addUserToGroup(input: { userId: string; group: Role }): Promise<void>;
  getUserOrgClaims(userId: string): Promise<DirectoryOrgMembership | null>;
}

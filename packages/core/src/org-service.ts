import { randomUUID } from "node:crypto";
import type { Clock, Db, Mailer } from "./ports/index.js";
import { AppError } from "./errors.js";
import { assertPermission } from "./authz.js";
import {
  OrgSchema,
  RoleSchema,
  UserSchema,
  type AuthClaims,
  type Org,
  type Role,
  type User,
} from "./types.js";

function orgPk(orgId: string): string {
  return `ORG#${orgId}`;
}
function userSk(userId: string): string {
  return `USER#${userId}`;
}
function metaSk(): string {
  return "META";
}
function inviteSk(inviteId: string): string {
  return `INVITE#${inviteId}`;
}

export interface CreateOrgWithOwnerInput {
  orgName: string;
  owner: {
    userId: string;
    email: string;
    name: string;
  };
}

export interface InviteUserInput {
  email: string;
  name: string;
  role: Role;
}

export class OrgService {
  constructor(
    private readonly db: Db,
    private readonly mailer: Mailer,
    private readonly clock: Clock,
    private readonly appUrl: string,
  ) {}

  async createOrgWithOwner(input: CreateOrgWithOwnerInput): Promise<{ org: Org; user: User }> {
    const now = this.clock.isoNow();
    const orgId = `org_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const org: Org = OrgSchema.parse({
      orgId,
      name: input.orgName,
      states: [],
      campusCount: 1,
      customerBand: "under_5000",
      plan: "none",
      createdAt: now,
      updatedAt: now,
    });
    const user: User = UserSchema.parse({
      userId: input.owner.userId,
      email: input.owner.email.toLowerCase(),
      name: input.owner.name,
      orgId,
      role: "owner",
      createdAt: now,
    });

    await this.db.put({
      item: {
        PK: orgPk(orgId),
        SK: metaSk(),
        GSI1PK: `ORGNAME#${org.name.toUpperCase()}`,
        GSI1SK: orgId,
        entityType: "Org",
        ...org,
      },
      conditionExpression: "attribute_not_exists(PK)",
    });
    await this.db.put({
      item: {
        PK: orgPk(orgId),
        SK: userSk(user.userId),
        GSI1PK: `EMAIL#${user.email}`,
        GSI1SK: user.userId,
        entityType: "User",
        ...user,
      },
      conditionExpression: "attribute_not_exists(PK)",
    });

    return { org, user };
  }

  async getOrg(claims: AuthClaims, orgId: string): Promise<Org> {
    if (claims.orgId !== orgId) {
      throw new AppError("NOT_FOUND", "Organization not found", 404);
    }
    assertPermission(claims.role, "org:read");
    const item = await this.db.get(orgPk(orgId), metaSk());
    if (!item || item.entityType !== "Org") {
      throw new AppError("NOT_FOUND", "Organization not found", 404);
    }
    return OrgSchema.parse(item);
  }

  async updateOrg(
    claims: AuthClaims,
    orgId: string,
    patch: Partial<
      Pick<Org, "name" | "opeid" | "states" | "campusCount" | "enrollment" | "customerBand">
    >,
  ): Promise<Org> {
    if (claims.orgId !== orgId) {
      throw new AppError("NOT_FOUND", "Organization not found", 404);
    }
    assertPermission(claims.role, "org:write");
    const current = await this.getOrg(claims, orgId);
    const updated = OrgSchema.parse({
      ...current,
      ...patch,
      orgId: current.orgId,
      updatedAt: this.clock.isoNow(),
    });
    await this.db.put({
      item: {
        PK: orgPk(orgId),
        SK: metaSk(),
        GSI1PK: `ORGNAME#${updated.name.toUpperCase()}`,
        GSI1SK: orgId,
        entityType: "Org",
        ...updated,
      },
    });
    return updated;
  }

  async getUser(claims: AuthClaims, userId: string): Promise<User> {
    const item = await this.db.get(orgPk(claims.orgId), userSk(userId));
    if (!item || item.entityType !== "User") {
      throw new AppError("NOT_FOUND", "User not found", 404);
    }
    const user = UserSchema.parse(item);
    if (user.orgId !== claims.orgId) {
      throw new AppError("NOT_FOUND", "User not found", 404);
    }
    return user;
  }

  async listUsers(claims: AuthClaims): Promise<User[]> {
    assertPermission(claims.role, "users:read");
    const result = await this.db.query({
      pk: orgPk(claims.orgId),
      skBeginsWith: "USER#",
    });
    return result.items
      .filter((item) => item.entityType === "User")
      .map((item) => UserSchema.parse(item));
  }

  async inviteUser(claims: AuthClaims, input: InviteUserInput): Promise<{ inviteId: string }> {
    assertPermission(claims.role, "users:invite");
    const role = RoleSchema.parse(input.role);
    if (role === "owner") {
      throw new AppError("VALIDATION", "Cannot invite another owner", 400);
    }
    const email = input.email.toLowerCase();
    const inviteId = randomUUID();
    const now = this.clock.isoNow();
    await this.db.put({
      item: {
        PK: orgPk(claims.orgId),
        SK: inviteSk(inviteId),
        GSI1PK: `INVITE_EMAIL#${email}`,
        GSI1SK: inviteId,
        entityType: "Invite",
        orgId: claims.orgId,
        inviteId,
        email,
        name: input.name,
        role,
        invitedBy: claims.userId,
        createdAt: now,
        status: "pending",
      },
    });

    await this.mailer.send({
      to: email,
      subject: "You're invited to AidSentry",
      text: [
        `Hi ${input.name},`,
        "",
        `${claims.email} invited you to join their school on AidSentry as ${role}.`,
        `Open ${this.appUrl}/sign-in to continue after your account is created.`,
        "",
        "Template generated by AidSentry. Not legal advice. Review with your qualified individual or counsel.",
      ].join("\n"),
    });

    return { inviteId };
  }

  async updateUserRole(claims: AuthClaims, userId: string, role: Role): Promise<User> {
    assertPermission(claims.role, "users:write");
    if (role === "owner") {
      throw new AppError("VALIDATION", "Cannot assign owner via role change", 400);
    }
    const user = await this.getUser(claims, userId);
    if (user.role === "owner") {
      throw new AppError("FORBIDDEN", "Cannot change the owner role", 403);
    }
    const updated = UserSchema.parse({ ...user, role });
    await this.db.put({
      item: {
        PK: orgPk(claims.orgId),
        SK: userSk(userId),
        GSI1PK: `EMAIL#${updated.email}`,
        GSI1SK: userId,
        entityType: "User",
        ...updated,
      },
    });
    return updated;
  }

  async removeUser(claims: AuthClaims, userId: string): Promise<void> {
    assertPermission(claims.role, "users:remove");
    if (claims.userId === userId) {
      throw new AppError("VALIDATION", "Cannot remove yourself", 400);
    }
    const user = await this.getUser(claims, userId);
    if (user.role === "owner") {
      throw new AppError("FORBIDDEN", "Cannot remove the owner", 403);
    }
    await this.db.delete(orgPk(claims.orgId), userSk(userId));
  }
}

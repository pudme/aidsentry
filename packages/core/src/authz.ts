import type { Role } from "./types.js";
import { AppError } from "./errors.js";

export type Permission =
  "org:read" | "org:write" | "users:read" | "users:invite" | "users:write" | "users:remove";

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: ["org:read", "org:write", "users:read", "users:invite", "users:write", "users:remove"],
  admin: ["org:read", "org:write", "users:read", "users:invite", "users:write", "users:remove"],
  contributor: ["org:read", "users:read"],
  auditor: ["org:read", "users:read"],
};

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function assertPermission(role: Role, permission: Permission): void {
  if (!roleHasPermission(role, permission)) {
    throw new AppError("FORBIDDEN", "You do not have permission for this action", 403);
  }
}

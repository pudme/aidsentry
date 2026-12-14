import { z } from "zod";

export const RoleSchema = z.enum(["owner", "admin", "contributor", "auditor"]);
export type Role = z.infer<typeof RoleSchema>;

export const OrgSchema = z.object({
  orgId: z.string().min(1),
  name: z.string().min(1).max(200),
  opeid: z.string().max(20).optional(),
  states: z.array(z.string().length(2)).default([]),
  campusCount: z.number().int().positive().default(1),
  enrollment: z.number().int().nonnegative().optional(),
  customerBand: z.enum(["under_5000", "5000_or_more"]).default("under_5000"),
  plan: z.enum(["none", "audit_pack", "starter", "growth", "pro"]).default("none"),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Org = z.infer<typeof OrgSchema>;

export const UserSchema = z.object({
  userId: z.string().min(1),
  email: z.string().email().max(320),
  name: z.string().min(1).max(200),
  orgId: z.string().min(1),
  role: RoleSchema,
  createdAt: z.string().datetime(),
});
export type User = z.infer<typeof UserSchema>;

export const AuthClaimsSchema = z.object({
  userId: z.string().min(1),
  orgId: z.string().min(1),
  role: RoleSchema,
  email: z.string().email(),
});
export type AuthClaims = z.infer<typeof AuthClaimsSchema>;

/** Identity after JWT verification; orgId/role may be absent before bootstrap. */
export const VerifiedIdentitySchema = z.object({
  userId: z.string().min(1),
  email: z.string().email(),
  /** True only when the IdP asserted the address is verified. Admin checks require it. */
  emailVerified: z.boolean().optional(),
  orgId: z.string().min(1).optional(),
  role: RoleSchema.optional(),
});
export type VerifiedIdentity = z.infer<typeof VerifiedIdentitySchema>;

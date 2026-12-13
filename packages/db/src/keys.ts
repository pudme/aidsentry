/** Single-table key helpers. Every tenant item is org-prefixed. */
export function orgPk(orgId: string): string {
  return `ORG#${orgId}`;
}

export function userSk(userId: string): string {
  return `USER#${userId}`;
}

export function metaSk(): string {
  return "META";
}

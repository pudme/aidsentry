export type AidsentryMode = "local" | "aws";

export function allowLocalAuth(mode: AidsentryMode): boolean {
  return mode === "local";
}

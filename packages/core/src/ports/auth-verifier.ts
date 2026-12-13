import type { VerifiedIdentity } from "../types.js";

export interface AuthVerifier {
  verifyAccessToken(token: string): Promise<VerifiedIdentity>;
}

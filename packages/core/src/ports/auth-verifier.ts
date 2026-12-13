import type { AuthClaims } from "../types.js";

export interface AuthVerifier {
  verifyAccessToken(token: string): Promise<AuthClaims>;
}

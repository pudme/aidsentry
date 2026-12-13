export interface AuthSession {
  accessToken: string;
  email: string;
  orgId?: string;
  userId?: string;
}

export type SignInResult =
  | { status: "authenticated"; session: AuthSession }
  | { status: "mfa_required"; challengeToken: string }
  | { status: "mfa_setup_required"; setupToken: string };

export interface AuthClient {
  signUp(input: {
    email: string;
    password: string;
    name: string;
    orgName: string;
  }): Promise<{ setupToken: string; orgId: string; userId: string }>;
  setupMfa(setupToken: string): Promise<{ secret: string; otpauthUrl: string }>;
  confirmMfa(token: string, code: string): Promise<AuthSession>;
  signIn(input: { email: string; password: string }): Promise<SignInResult>;
  forgotPassword(email: string): Promise<void>;
  confirmForgotPassword(input: { email: string; code: string; newPassword: string }): Promise<void>;
  signOut(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
  getAccessToken(): Promise<string | null>;
}

import type { AuthClient, AuthSession, SignInResult } from "./types";

/**
 * Cognito-backed AuthClient for AWS mode.
 * Wired to Cognito Hosted UI / SRP in a later deploy phase; methods throw until config is present.
 */
export class CognitoAuthClient implements AuthClient {
  constructor(
    private readonly config: {
      userPoolId: string;
      clientId: string;
      domain: string;
    },
  ) {}

  private notReady(): never {
    throw new Error(
      "Cognito auth is configured for AWS mode only. Use local mode for development.",
    );
  }

  async signUp(): Promise<{ setupToken: string; orgId: string; userId: string }> {
    this.notReady();
  }
  async setupMfa(): Promise<{ secret: string; otpauthUrl: string }> {
    this.notReady();
  }
  async confirmMfa(): Promise<AuthSession> {
    this.notReady();
  }
  async signIn(): Promise<SignInResult> {
    this.notReady();
  }
  async forgotPassword(): Promise<void> {
    this.notReady();
  }
  async confirmForgotPassword(): Promise<void> {
    this.notReady();
  }
  async signOut(): Promise<void> {
    this.notReady();
  }
  async getSession(): Promise<AuthSession | null> {
    void this.config;
    return null;
  }
  async getAccessToken(): Promise<string | null> {
    return null;
  }
}

import { CognitoIdentityProviderClient } from "@aws-sdk/client-cognito-identity-provider";
import { createCognitoSdk, type CognitoSdk } from "./cognito-sdk";
import type { AuthClient, AuthSession, SignInResult } from "./types";

const SESSION_KEY = "aidsentry.cognito.session";

export interface CognitoAuthClientConfig {
  userPoolId: string;
  clientId: string;
  domain: string;
  region?: string;
}

export interface SrpEngine {
  generateA(): Promise<{ srpA: string; privateState: unknown }>;
  buildPasswordVerifierResponse(input: {
    email: string;
    password: string;
    privateState: unknown;
    challengeParameters: Record<string, string>;
  }): Promise<Record<string, string>>;
}

export interface CognitoAuthClientDeps {
  sdk?: CognitoSdk;
  srp?: SrpEngine;
}

function readSession(): AuthSession | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

function writeSession(session: AuthSession | null): void {
  if (typeof localStorage === "undefined") return;
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

/**
 * Deterministic SRP engine for tests and for environments that inject challenge math.
 * Production AuthProvider should pass a real engine; tests pass this with fixed values.
 */
export class InjectableSrpEngine implements SrpEngine {
  constructor(
    private readonly impl: {
      generateA: SrpEngine["generateA"];
      buildPasswordVerifierResponse: SrpEngine["buildPasswordVerifierResponse"];
    },
  ) {}
  generateA() {
    return this.impl.generateA();
  }
  buildPasswordVerifierResponse(input: Parameters<SrpEngine["buildPasswordVerifierResponse"]>[0]) {
    return this.impl.buildPasswordVerifierResponse(input);
  }
}

export class CognitoAuthClient implements AuthClient {
  private readonly sdk: CognitoSdk;
  private readonly srp: SrpEngine;
  private pendingEmail?: string;

  constructor(
    private readonly config: CognitoAuthClientConfig,
    deps: CognitoAuthClientDeps = {},
  ) {
    this.sdk =
      deps.sdk ??
      createCognitoSdk(new CognitoIdentityProviderClient({ region: config.region ?? "us-east-1" }));
    this.srp =
      deps.srp ??
      new InjectableSrpEngine({
        async generateA() {
          // Browser production path: large ephemeral A; tests override this engine.
          const bytes = new Uint8Array(32);
          crypto.getRandomValues(bytes);
          return {
            srpA: Array.from(bytes)
              .map((b) => b.toString(16).padStart(2, "0"))
              .join(""),
            privateState: { bytes },
          };
        },
        async buildPasswordVerifierResponse(input) {
          const { computePasswordVerifierSignature } = await import("./cognito-srp-signature");
          const signature = await computePasswordVerifierSignature({
            hkdf: input.password,
            poolName: config.userPoolId.split("_")[0] ?? "pool",
            username: input.challengeParameters.USERNAME ?? input.email,
            secretBlock: input.challengeParameters.SECRET_BLOCK ?? "",
            dateNow: new Date().toUTCString(),
          });
          return {
            USERNAME: input.challengeParameters.USERNAME ?? input.email,
            PASSWORD_CLAIM_SECRET_BLOCK: input.challengeParameters.SECRET_BLOCK ?? "",
            TIMESTAMP: new Date().toUTCString(),
            PASSWORD_CLAIM_SIGNATURE: signature,
          };
        },
      });
  }

  async signUp(input: { email: string; password: string; name: string; orgName: string }): Promise<{
    setupToken: string;
    orgId: string;
    userId: string;
    confirmationRequired?: boolean;
  }> {
    const result = await this.sdk.signUp({
      clientId: this.config.clientId,
      email: input.email.toLowerCase(),
      password: input.password,
      name: input.name,
      orgName: input.orgName,
    });
    return {
      userId: result.userSub,
      orgId: "",
      setupToken: "",
      confirmationRequired: true,
    };
  }

  async confirmSignUp(input: { email: string; code: string }): Promise<void> {
    await this.sdk.confirmSignUp({
      clientId: this.config.clientId,
      email: input.email.toLowerCase(),
      code: input.code,
    });
  }

  async setupMfa(setupToken: string): Promise<{ secret: string; otpauthUrl: string }> {
    const result = await this.sdk.associateSoftwareToken({
      accessToken: setupToken.startsWith("session:") ? undefined : setupToken,
      session: setupToken.startsWith("session:") ? setupToken.slice("session:".length) : undefined,
    });
    if (result.session && typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("aidsentry.cognito.mfaSession", result.session);
    }
    const email = this.pendingEmail ?? "user";
    return {
      secret: result.secretCode,
      otpauthUrl: `otpauth://totp/AidSentry:${email}?secret=${result.secretCode}&issuer=AidSentry`,
    };
  }

  async confirmMfa(token: string, code: string): Promise<AuthSession> {
    const storedSession =
      typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem("aidsentry.cognito.mfaSession")
        : null;
    const challenge =
      typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem("aidsentry.cognito.challenge")
        : null;

    if (token.startsWith("challenge:") || challenge === "SOFTWARE_TOKEN_MFA") {
      const challengeSession =
        (typeof sessionStorage !== "undefined"
          ? sessionStorage.getItem("aidsentry.cognito.challengeSession")
          : null) ??
        storedSession ??
        token.replace(/^challenge:/, "");
      const result = await this.sdk.respondToAuthChallenge({
        clientId: this.config.clientId,
        challengeName: "SOFTWARE_TOKEN_MFA",
        session: challengeSession,
        responses: {
          USERNAME: this.pendingEmail ?? "",
          SOFTWARE_TOKEN_MFA_CODE: code,
        },
      });
      const auth = result.AuthenticationResult;
      if (!auth?.AccessToken) {
        throw new Error("MFA challenge did not return tokens");
      }
      const authSession: AuthSession = {
        accessToken: auth.AccessToken,
        idToken: auth.IdToken,
        refreshToken: auth.RefreshToken,
        email: this.pendingEmail ?? "",
      };
      writeSession(authSession);
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("aidsentry.cognito.challenge");
        sessionStorage.removeItem("aidsentry.cognito.challengeSession");
      }
      return authSession;
    }

    await this.sdk.verifySoftwareToken({
      accessToken: token.startsWith("session:") ? undefined : token,
      session: storedSession ?? (token.startsWith("session:") ? token.slice(8) : undefined),
      code,
    });
    const existing = readSession();
    if (existing?.accessToken) {
      return existing;
    }
    if (!token.startsWith("session:")) {
      const authSession: AuthSession = {
        accessToken: token,
        email: this.pendingEmail ?? "",
      };
      writeSession(authSession);
      return authSession;
    }
    throw new Error("MFA confirmed; sign in again to continue");
  }

  async signIn(input: { email: string; password: string }): Promise<SignInResult> {
    this.pendingEmail = input.email.toLowerCase();
    const { srpA, privateState } = await this.srp.generateA();

    const initiated = await this.sdk.initiateUserSrpAuth({
      clientId: this.config.clientId,
      email: this.pendingEmail,
      srpA,
    });

    if (initiated.ChallengeName === "PASSWORD_VERIFIER") {
      const responses = await this.srp.buildPasswordVerifierResponse({
        email: this.pendingEmail,
        password: input.password,
        privateState,
        challengeParameters: initiated.ChallengeParameters ?? {},
      });
      const verified = await this.sdk.respondToAuthChallenge({
        clientId: this.config.clientId,
        challengeName: "PASSWORD_VERIFIER",
        session: initiated.Session,
        responses,
      });
      return this.mapAuthResult(
        verified.ChallengeName,
        verified.Session,
        verified.AuthenticationResult,
      );
    }

    return this.mapAuthResult(
      initiated.ChallengeName,
      initiated.Session,
      initiated.AuthenticationResult,
    );
  }

  async forgotPassword(email: string): Promise<void> {
    await this.sdk.forgotPassword({
      clientId: this.config.clientId,
      email: email.toLowerCase(),
    });
  }

  async confirmForgotPassword(input: {
    email: string;
    code: string;
    newPassword: string;
  }): Promise<void> {
    await this.sdk.confirmForgotPassword({
      clientId: this.config.clientId,
      email: input.email.toLowerCase(),
      code: input.code,
      newPassword: input.newPassword,
    });
  }

  async signOut(): Promise<void> {
    const session = readSession();
    if (session?.accessToken) {
      try {
        await this.sdk.globalSignOut({ accessToken: session.accessToken });
      } catch {
        // Clear local session even if Cognito rejects an expired token.
      }
    }
    writeSession(null);
  }

  async getSession(): Promise<AuthSession | null> {
    return readSession();
  }

  async getAccessToken(): Promise<string | null> {
    return readSession()?.accessToken ?? null;
  }

  async refreshSession(): Promise<AuthSession | null> {
    const current = readSession();
    if (!current?.refreshToken) {
      return null;
    }
    const refreshed = await this.sdk.refreshToken({
      clientId: this.config.clientId,
      refreshToken: current.refreshToken,
    });
    const auth = refreshed.AuthenticationResult;
    if (!auth?.AccessToken) {
      return null;
    }
    const next: AuthSession = {
      ...current,
      accessToken: auth.AccessToken,
      idToken: auth.IdToken ?? current.idToken,
      refreshToken: auth.RefreshToken ?? current.refreshToken,
    };
    writeSession(next);
    return next;
  }

  private mapAuthResult(
    challengeName: string | undefined,
    session: string | undefined,
    auth: { AccessToken?: string; IdToken?: string; RefreshToken?: string } | undefined,
  ): SignInResult {
    if (challengeName === "SOFTWARE_TOKEN_MFA") {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem("aidsentry.cognito.challenge", "SOFTWARE_TOKEN_MFA");
        if (session) sessionStorage.setItem("aidsentry.cognito.challengeSession", session);
      }
      return { status: "mfa_required", challengeToken: `challenge:${session ?? ""}` };
    }
    if (challengeName === "MFA_SETUP") {
      if (typeof sessionStorage !== "undefined" && session) {
        sessionStorage.setItem("aidsentry.cognito.mfaSession", session);
      }
      return { status: "mfa_setup_required", setupToken: `session:${session ?? ""}` };
    }
    if (auth?.AccessToken) {
      const authSession: AuthSession = {
        accessToken: auth.AccessToken,
        idToken: auth.IdToken,
        refreshToken: auth.RefreshToken,
        email: this.pendingEmail ?? "",
      };
      writeSession(authSession);
      return { status: "authenticated", session: authSession };
    }
    throw new Error(`Unhandled Cognito auth result: ${challengeName ?? "unknown"}`);
  }
}

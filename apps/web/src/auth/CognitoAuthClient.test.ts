import { beforeEach, describe, expect, it, vi } from "vitest";
import { CognitoAuthClient, InjectableSrpEngine } from "./CognitoAuthClient";
import type { CognitoSdk } from "./cognito-sdk";

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

describe("CognitoAuthClient", () => {
  const sdk: CognitoSdk = {
    signUp: vi.fn(),
    confirmSignUp: vi.fn(),
    initiateUserSrpAuth: vi.fn(),
    respondToAuthChallenge: vi.fn(),
    associateSoftwareToken: vi.fn(),
    verifySoftwareToken: vi.fn(),
    forgotPassword: vi.fn(),
    confirmForgotPassword: vi.fn(),
    globalSignOut: vi.fn(),
    refreshToken: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(globalThis, "localStorage", {
      value: memoryStorage(),
      configurable: true,
    });
    Object.defineProperty(globalThis, "sessionStorage", {
      value: memoryStorage(),
      configurable: true,
    });
  });

  const client = () =>
    new CognitoAuthClient(
      { userPoolId: "us-east-1_test", clientId: "client", domain: "example" },
      {
        sdk,
        srp: new InjectableSrpEngine({
          generateA: async () => ({ srpA: "AA", privateState: {} }),
          buildPasswordVerifierResponse: async () => ({
            USERNAME: "owner@school.example",
            PASSWORD_CLAIM_SECRET_BLOCK: "block",
            TIMESTAMP: "now",
            PASSWORD_CLAIM_SIGNATURE: "sig",
          }),
        }),
      },
    );

  it("signUp calls Cognito SignUp SDK", async () => {
    vi.mocked(sdk.signUp).mockResolvedValue({ userSub: "sub-1" });
    const result = await client().signUp({
      email: "Owner@school.example",
      password: "Password123!ab",
      name: "Owner",
      orgName: "School",
    });
    expect(sdk.signUp).toHaveBeenCalledWith(
      expect.objectContaining({ email: "owner@school.example", orgName: "School" }),
    );
    expect(result.userId).toBe("sub-1");
    expect(result.confirmationRequired).toBe(true);
  });

  it("signIn uses USER_SRP_AUTH then PASSWORD_VERIFIER", async () => {
    vi.mocked(sdk.initiateUserSrpAuth).mockResolvedValue({
      ChallengeName: "PASSWORD_VERIFIER",
      Session: "sess-1",
      ChallengeParameters: { USERNAME: "owner@school.example", SECRET_BLOCK: "block" },
      $metadata: {},
    });
    vi.mocked(sdk.respondToAuthChallenge).mockResolvedValue({
      ChallengeName: "SOFTWARE_TOKEN_MFA",
      Session: "sess-2",
      $metadata: {},
    });

    const result = await client().signIn({
      email: "owner@school.example",
      password: "Password123!ab",
    });

    expect(sdk.initiateUserSrpAuth).toHaveBeenCalledWith(
      expect.objectContaining({ srpA: "AA", email: "owner@school.example" }),
    );
    expect(sdk.respondToAuthChallenge).toHaveBeenCalledWith(
      expect.objectContaining({ challengeName: "PASSWORD_VERIFIER", session: "sess-1" }),
    );
    expect(result.status).toBe("mfa_required");
  });

  it("confirmMfa responds to SOFTWARE_TOKEN_MFA", async () => {
    sessionStorage.setItem("aidsentry.cognito.challenge", "SOFTWARE_TOKEN_MFA");
    sessionStorage.setItem("aidsentry.cognito.challengeSession", "sess-mfa");
    vi.mocked(sdk.respondToAuthChallenge).mockResolvedValue({
      AuthenticationResult: {
        AccessToken: "access",
        IdToken: "id",
        RefreshToken: "refresh",
      },
      $metadata: {},
    });

    const auth = client();
    await auth.signIn({ email: "owner@school.example", password: "x" }).catch(() => undefined);
    // force pending email
    vi.mocked(sdk.initiateUserSrpAuth).mockResolvedValue({
      ChallengeName: "SOFTWARE_TOKEN_MFA",
      Session: "sess-mfa",
      $metadata: {},
    });
    await auth.signIn({ email: "owner@school.example", password: "Password123!ab" });

    const session = await auth.confirmMfa("challenge:sess-mfa", "123456");
    expect(session.accessToken).toBe("access");
    expect(sdk.respondToAuthChallenge).toHaveBeenCalledWith(
      expect.objectContaining({
        challengeName: "SOFTWARE_TOKEN_MFA",
        responses: expect.objectContaining({ SOFTWARE_TOKEN_MFA_CODE: "123456" }),
      }),
    );
  });

  it("forgotPassword / confirmForgotPassword / signOut / refresh call SDK", async () => {
    const auth = client();
    vi.mocked(sdk.forgotPassword).mockResolvedValue();
    vi.mocked(sdk.confirmForgotPassword).mockResolvedValue();
    vi.mocked(sdk.globalSignOut).mockResolvedValue();
    vi.mocked(sdk.refreshToken).mockResolvedValue({
      AuthenticationResult: { AccessToken: "new-access" },
      $metadata: {},
    });

    await auth.forgotPassword("owner@school.example");
    await auth.confirmForgotPassword({
      email: "owner@school.example",
      code: "123456",
      newPassword: "Password123!ab",
    });
    localStorage.setItem(
      "aidsentry.cognito.session",
      JSON.stringify({
        accessToken: "access",
        refreshToken: "refresh",
        email: "owner@school.example",
      }),
    );
    await auth.refreshSession();
    await auth.signOut();

    expect(sdk.forgotPassword).toHaveBeenCalled();
    expect(sdk.confirmForgotPassword).toHaveBeenCalled();
    expect(sdk.refreshToken).toHaveBeenCalled();
    expect(sdk.globalSignOut).toHaveBeenCalled();
    expect(await auth.getSession()).toBeNull();
  });
});

/**
 * Thin wrappers around Cognito Identity Provider commands used by CognitoAuthClient.
 * Injected in unit tests via aws-sdk-client-mock.
 */
import {
  AssociateSoftwareTokenCommand,
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ConfirmSignUpCommand,
  ForgotPasswordCommand,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  SignUpCommand,
  VerifySoftwareTokenCommand,
  type InitiateAuthCommandOutput,
  type RespondToAuthChallengeCommandOutput,
} from "@aws-sdk/client-cognito-identity-provider";

export interface CognitoSdk {
  signUp(input: {
    clientId: string;
    email: string;
    password: string;
    name: string;
    orgName: string;
  }): Promise<{ userSub: string }>;
  confirmSignUp(input: { clientId: string; email: string; code: string }): Promise<void>;
  initiateUserSrpAuth(input: {
    clientId: string;
    email: string;
    srpA: string;
  }): Promise<InitiateAuthCommandOutput>;
  respondToAuthChallenge(input: {
    clientId: string;
    challengeName: string;
    session?: string;
    responses: Record<string, string>;
  }): Promise<RespondToAuthChallengeCommandOutput>;
  associateSoftwareToken(input: {
    accessToken?: string;
    session?: string;
  }): Promise<{ secretCode: string; session?: string }>;
  verifySoftwareToken(input: {
    accessToken?: string;
    session?: string;
    code: string;
  }): Promise<{ status?: string; session?: string }>;
  forgotPassword(input: { clientId: string; email: string }): Promise<void>;
  confirmForgotPassword(input: {
    clientId: string;
    email: string;
    code: string;
    newPassword: string;
  }): Promise<void>;
  globalSignOut(input: { accessToken: string }): Promise<void>;
  refreshToken(input: {
    clientId: string;
    refreshToken: string;
  }): Promise<InitiateAuthCommandOutput>;
}

export function createCognitoSdk(client: CognitoIdentityProviderClient): CognitoSdk {
  return {
    async signUp(input) {
      const result = await client.send(
        new SignUpCommand({
          ClientId: input.clientId,
          Username: input.email,
          Password: input.password,
          UserAttributes: [
            { Name: "email", Value: input.email },
            { Name: "name", Value: input.name },
          ],
          ClientMetadata: { orgName: input.orgName },
        }),
      );
      return { userSub: result.UserSub ?? input.email };
    },
    async confirmSignUp(input) {
      await client.send(
        new ConfirmSignUpCommand({
          ClientId: input.clientId,
          Username: input.email,
          ConfirmationCode: input.code,
        }),
      );
    },
    async initiateUserSrpAuth(input) {
      return client.send(
        new InitiateAuthCommand({
          AuthFlow: "USER_SRP_AUTH",
          ClientId: input.clientId,
          AuthParameters: {
            USERNAME: input.email,
            SRP_A: input.srpA,
          },
        }),
      );
    },
    async respondToAuthChallenge(input) {
      return client.send(
        new RespondToAuthChallengeCommand({
          ClientId: input.clientId,
          ChallengeName: input.challengeName as
            "PASSWORD_VERIFIER" | "SOFTWARE_TOKEN_MFA" | "MFA_SETUP",
          Session: input.session,
          ChallengeResponses: input.responses,
        }),
      );
    },
    async associateSoftwareToken(input) {
      const result = await client.send(
        new AssociateSoftwareTokenCommand({
          AccessToken: input.accessToken,
          Session: input.session,
        }),
      );
      if (!result.SecretCode) {
        throw new Error("Cognito did not return a TOTP secret");
      }
      return { secretCode: result.SecretCode, session: result.Session };
    },
    async verifySoftwareToken(input) {
      const result = await client.send(
        new VerifySoftwareTokenCommand({
          AccessToken: input.accessToken,
          Session: input.session,
          UserCode: input.code,
          FriendlyDeviceName: "AidSentry",
        }),
      );
      return { status: result.Status, session: result.Session };
    },
    async forgotPassword(input) {
      await client.send(
        new ForgotPasswordCommand({
          ClientId: input.clientId,
          Username: input.email,
        }),
      );
    },
    async confirmForgotPassword(input) {
      await client.send(
        new ConfirmForgotPasswordCommand({
          ClientId: input.clientId,
          Username: input.email,
          ConfirmationCode: input.code,
          Password: input.newPassword,
        }),
      );
    },
    async globalSignOut(input) {
      await client.send(
        new GlobalSignOutCommand({
          AccessToken: input.accessToken,
        }),
      );
    },
    async refreshToken(input) {
      return client.send(
        new InitiateAuthCommand({
          AuthFlow: "REFRESH_TOKEN_AUTH",
          ClientId: input.clientId,
          AuthParameters: {
            REFRESH_TOKEN: input.refreshToken,
          },
        }),
      );
    },
  };
}

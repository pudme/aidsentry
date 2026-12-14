import { beforeEach, describe, expect, it } from "vitest";
import { mockClient } from "aws-sdk-client-mock";
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminUpdateUserAttributesCommand,
  CognitoIdentityProviderClient,
} from "@aws-sdk/client-cognito-identity-provider";
import { AwsUserDirectory } from "./user-directory.js";

const cognitoMock = mockClient(CognitoIdentityProviderClient);

describe("AwsUserDirectory", () => {
  beforeEach(() => {
    cognitoMock.reset();
  });

  it("invites with AdminCreateUser, org claims, and group membership", async () => {
    cognitoMock.on(AdminCreateUserCommand).resolves({
      User: { Username: "invited-sub" },
    });
    cognitoMock.on(AdminAddUserToGroupCommand).resolves({});

    const directory = new AwsUserDirectory({
      userPoolId: "us-east-1_test",
      client: cognitoMock as unknown as CognitoIdentityProviderClient,
    });

    const result = await directory.inviteUser({
      email: "new@school.example",
      name: "New Admin",
      role: "admin",
      orgId: "org_abc",
    });

    expect(result.userId).toBe("invited-sub");
    expect(cognitoMock.commandCalls(AdminCreateUserCommand)).toHaveLength(1);
    const createInput = cognitoMock.commandCalls(AdminCreateUserCommand)[0]?.args[0].input;
    expect(createInput?.UserAttributes).toEqual(
      expect.arrayContaining([
        { Name: "custom:orgId", Value: "org_abc" },
        { Name: "custom:role", Value: "admin" },
      ]),
    );
    expect(cognitoMock.commandCalls(AdminAddUserToGroupCommand)[0]?.args[0].input).toMatchObject({
      Username: "invited-sub",
      GroupName: "admin",
    });
  });

  it("sets org claims via AdminUpdateUserAttributes", async () => {
    cognitoMock.on(AdminUpdateUserAttributesCommand).resolves({});
    const directory = new AwsUserDirectory({
      userPoolId: "us-east-1_test",
      client: cognitoMock as unknown as CognitoIdentityProviderClient,
    });

    await directory.setUserOrgClaims({
      userId: "user-1",
      orgId: "org_xyz",
      role: "owner",
    });

    expect(
      cognitoMock.commandCalls(AdminUpdateUserAttributesCommand)[0]?.args[0].input,
    ).toMatchObject({
      Username: "user-1",
      UserAttributes: [
        { Name: "custom:orgId", Value: "org_xyz" },
        { Name: "custom:role", Value: "owner" },
      ],
    });
  });
});

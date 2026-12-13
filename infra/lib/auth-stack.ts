import * as cdk from "aws-cdk-lib";
import * as certificatemanager from "aws-cdk-lib/aws-certificatemanager";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as route53 from "aws-cdk-lib/aws-route53";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface AuthStackProps extends cdk.StackProps {
  config: StageConfig;
  /** Shared cert covering auth.<domain> when custom domain is enabled. */
  authCertificate?: certificatemanager.ICertificate;
}

export class AuthStack extends cdk.Stack {
  readonly userPool: cognito.UserPool;
  readonly userPoolClient: cognito.UserPoolClient;
  readonly userPoolDomain: cognito.UserPoolDomain;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const { config } = props;

    const preToken = new lambda.Function(this, "PreTokenGeneration", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      memorySize: 128,
      timeout: cdk.Duration.seconds(5),
      code: lambda.Code.fromInline(`
exports.handler = async (event) => {
  const orgId = event.request.userAttributes["custom:orgId"] || "";
  const role = event.request.userAttributes["custom:role"] || "contributor";
  event.response = {
    claimsOverrideDetails: {
      claimsToAddOrOverride: {
        "custom:orgId": orgId,
        "custom:role": role,
        orgId,
        role,
      },
    },
  };
  return event;
};
`),
    });

    this.userPool = new cognito.UserPool(this, "UserPool", {
      userPoolName: `aidsentry-${config.stage}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 12,
        requireLowercase: true,
        requireUppercase: true,
        requireDigits: true,
        requireSymbols: true,
      },
      featurePlan: cognito.FeaturePlan.LITE,
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      customAttributes: {
        orgId: new cognito.StringAttribute({ mutable: true, minLen: 1, maxLen: 64 }),
        role: new cognito.StringAttribute({ mutable: true, minLen: 1, maxLen: 32 }),
      },
      lambdaTriggers: {
        preTokenGeneration: preToken,
      },
      removalPolicy: config.stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    for (const group of ["owner", "admin", "contributor", "auditor"] as const) {
      new cognito.CfnUserPoolGroup(this, `Group${group}`, {
        userPoolId: this.userPool.userPoolId,
        groupName: group,
      });
    }

    // Standard + custom attributes the client may read. custom:orgId is intentionally
    // omitted from writeAttributes so only AdminUpdateUserAttributes / trusted Lambdas set it.
    const readAttrs = new cognito.ClientAttributes()
      .withStandardAttributes({ email: true, emailVerified: true, fullname: true })
      .withCustomAttributes("orgId", "role");
    const writeAttrs = new cognito.ClientAttributes().withStandardAttributes({
      email: true,
      fullname: true,
    });

    this.userPoolClient = this.userPool.addClient("AppClient", {
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      preventUserExistenceErrors: true,
      accessTokenValidity: cdk.Duration.minutes(60),
      idTokenValidity: cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(30),
      enableTokenRevocation: true,
      readAttributes: readAttrs,
      writeAttributes: writeAttrs,
    });

    if (config.appDomain && config.hostedZoneId && props.authCertificate) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, "Zone", {
        hostedZoneId: config.hostedZoneId,
        zoneName: config.appDomain,
      });
      this.userPoolDomain = this.userPool.addDomain("CustomDomain", {
        customDomain: {
          domainName: `auth.${config.appDomain}`,
          certificate: props.authCertificate,
        },
      });
      new route53.ARecord(this, "AuthAlias", {
        zone,
        recordName: "auth",
        target: route53.RecordTarget.fromAlias({
          bind: () => ({
            dnsName: this.userPoolDomain.cloudFrontEndpoint,
            hostedZoneId: "Z2FDTNDATAQYW2", // CloudFront hosted zone id
          }),
        }),
      });
    } else {
      this.userPoolDomain = this.userPool.addDomain("PrefixDomain", {
        cognitoDomain: { domainPrefix: `aidsentry-${config.stage}-${cdk.Aws.ACCOUNT_ID}` },
      });
    }

    NagSuppressions.addResourceSuppressions(
      preToken,
      [
        {
          id: "AwsSolutions-IAM4",
          reason: "Pre-token Lambda uses basic execution role only; no data plane access.",
          appliesTo: [
            "Policy::arn:<AWS::Partition>:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
          ],
        },
        {
          id: "AwsSolutions-L1",
          reason: "Pinned to Node.js 22 explicitly for arm64 Lambda runtime consistency.",
        },
      ],
      true,
    );

    NagSuppressions.addResourceSuppressions(this.userPool, [
      {
        id: "AwsSolutions-COG8",
        reason:
          "Cognito Plus/advanced security is deferred for cheap-by-default (<$25/mo). MFA is required; enable Plus after revenue justifies it.",
      },
    ]);
  }
}

import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as cdk from "aws-cdk-lib";
import * as certificatemanager from "aws-cdk-lib/aws-certificatemanager";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as route53 from "aws-cdk-lib/aws-route53";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export interface AuthStackProps extends cdk.StackProps {
  config: StageConfig;
  table: dynamodb.ITable;
  /** Shared cert covering auth.<domain> when custom domain is enabled. */
  authCertificate?: certificatemanager.ICertificate;
}

export class AuthStack extends cdk.Stack {
  readonly userPool: cognito.UserPool;
  readonly userPoolClient: cognito.UserPoolClient;
  readonly userPoolDomain: cognito.UserPoolDomain;
  readonly preTokenFunction: NodejsFunction;
  readonly postConfirmationFunction: NodejsFunction;

  constructor(scope: Construct, id: string, props: AuthStackProps) {
    super(scope, id, props);
    const { config } = props;

    this.preTokenFunction = new NodejsFunction(this, "PreTokenGeneration", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      entry: path.join(here, "../lambdas/pre-token-generation.ts"),
      handler: "handler",
      memorySize: 128,
      timeout: cdk.Duration.seconds(5),
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node22",
        forceDockerBundling: false,
      },
    });

    const repoRoot = path.join(here, "../..");
    this.postConfirmationFunction = new NodejsFunction(this, "PostConfirmation", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      entry: path.join(repoRoot, "services/api/src/triggers/post-confirmation.ts"),
      handler: "handler",
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      projectRoot: repoRoot,
      depsLockFilePath: path.join(repoRoot, "pnpm-lock.yaml"),
      environment: {
        AIDSENTRY_MODE: "aws",
        TABLE_NAME: props.table.tableName,
        FROM_EMAIL: config.fromEmail ?? "noreply@example.com",
        APP_URL: config.appDomain ? `https://${config.appDomain}` : "https://example.com",
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node22",
        forceDockerBundling: false,
      },
    });
    props.table.grantReadWriteData(this.postConfirmationFunction);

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
        preTokenGeneration: this.preTokenFunction,
        postConfirmation: this.postConfirmationFunction,
      },
      removalPolicy: config.stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    // Resource wildcard avoids a Lambda↔UserPool cycle (pool triggers reference the function).
    this.postConfirmationFunction.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["cognito-idp:AdminUpdateUserAttributes", "cognito-idp:AdminAddUserToGroup"],
        resources: [`arn:aws:cognito-idp:${this.region}:${this.account}:userpool/*`],
      }),
    );

    for (const group of ["owner", "admin", "contributor", "auditor"] as const) {
      new cognito.CfnUserPoolGroup(this, `Group${group}`, {
        userPoolId: this.userPool.userPoolId,
        groupName: group,
      });
    }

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
            hostedZoneId: "Z2FDTNDATAQYW2",
          }),
        }),
      });
    } else {
      this.userPoolDomain = this.userPool.addDomain("PrefixDomain", {
        cognitoDomain: { domainPrefix: `aidsentry-${config.stage}-${cdk.Aws.ACCOUNT_ID}` },
      });
    }

    for (const fn of [this.preTokenFunction, this.postConfirmationFunction]) {
      NagSuppressions.addResourceSuppressions(
        fn,
        [
          {
            id: "AwsSolutions-IAM4",
            reason: "Trigger Lambdas use AWS managed basic execution role plus scoped grants.",
            appliesTo: [
              "Policy::arn:<AWS::Partition>:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
            ],
          },
          {
            id: "AwsSolutions-IAM5",
            reason: "DynamoDB index wildcards from grantReadWriteData on the single-table design.",
          },
          {
            id: "AwsSolutions-L1",
            reason: "Pinned to Node.js 22 explicitly for arm64 Lambda runtime consistency.",
          },
        ],
        true,
      );
    }

    NagSuppressions.addResourceSuppressions(this.userPool, [
      {
        id: "AwsSolutions-COG8",
        reason:
          "Cognito Plus/advanced security is deferred for cheap-by-default (<$25/mo). MFA is required; enable Plus after revenue justifies it.",
      },
    ]);
  }
}

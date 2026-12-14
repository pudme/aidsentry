import { Aspects } from "aws-cdk-lib";
import { Annotations, Match, Template } from "aws-cdk-lib/assertions";
import { AwsSolutionsChecks } from "cdk-nag";
import * as cdk from "aws-cdk-lib";
import { describe, expect, it } from "vitest";
import type { StageConfig } from "../config/types.js";
import { ApiStack } from "../lib/api-stack.js";
import { AuthStack } from "../lib/auth-stack.js";
import { DataStack } from "../lib/data-stack.js";
import { DomainStack } from "../lib/domain-stack.js";
import { GithubOidcStack } from "../lib/github-oidc-stack.js";
import { OpsStack } from "../lib/ops-stack.js";
import { WebStack } from "../lib/web-stack.js";

const baseConfig: StageConfig = {
  stage: "dev",
  enableWaf: false,
  stripeMode: "test",
  supportEmail: "support@school.test",
  alarmEmail: "ops@school.test",
  fromEmail: "noreply@school.test",
};

function wireAuthApiWeb(
  app: cdk.App,
  env: { account: string; region: string },
  config: StageConfig,
  data: DataStack,
  authCertificate?: import("aws-cdk-lib/aws-certificatemanager").ICertificate,
  webCertificate?: import("aws-cdk-lib/aws-certificatemanager").ICertificate,
) {
  const auth = new AuthStack(app, "Auth", {
    env,
    config,
    table: data.table,
    authCertificate,
    appUrlParamName: data.appUrlParamName,
    fromEmailParamName: data.fromEmailParamName,
    supportEmailParamName: data.supportEmailParamName,
  });
  const api = new ApiStack(app, "Api", {
    env,
    config,
    table: data.table,
    evidenceBucket: data.evidenceBucket,
    documentsBucket: data.documentsBucket,
    userPool: auth.userPool,
    userPoolClient: auth.userPoolClient,
    appUrlParamName: data.appUrlParamName,
    fromEmailParamName: data.fromEmailParamName,
    supportEmailParamName: data.supportEmailParamName,
    unsubscribeSigningSecretParamName: data.unsubscribeSigningSecretParamName,
  });
  const web = new WebStack(app, "Web", {
    env,
    config,
    encryptionKey: data.key,
    httpApi: api.httpApi,
    userPool: auth.userPool,
    userPoolClient: auth.userPoolClient,
    userPoolDomain: auth.userPoolDomain,
    certificate: webCertificate,
    appUrlParamName: data.appUrlParamName,
    supportEmailParamName: data.supportEmailParamName,
  });
  return { auth, api, web };
}

function synthNoDomain() {
  const app = new cdk.App();
  const env = { account: "000000000000", region: "us-east-1" };
  const config = { ...baseConfig };
  const data = new DataStack(app, "Data", { env, config });
  const { auth, api, web } = wireAuthApiWeb(app, env, config, data);
  const ops = new OpsStack(app, "Ops", {
    env,
    config,
    apiFunction: api.apiFunction,
    httpApi: api.httpApi,
  });
  const oidc = new GithubOidcStack(app, "Oidc", { env, config });
  Aspects.of(app).add(new AwsSolutionsChecks({ verbose: true }));
  return { data, auth, api, web, ops, oidc };
}

function synthWithDomain() {
  const app = new cdk.App();
  const env = { account: "000000000000", region: "us-east-1" };
  const config: StageConfig = {
    ...baseConfig,
    appDomain: "example.test",
    hostedZoneId: "Z00000000000000000000",
    fromEmail: "noreply@example.test",
  };
  const data = new DataStack(app, "Data", { env, config });
  const domain = new DomainStack(app, "Domain", { env, config });
  const { auth, web } = wireAuthApiWeb(
    app,
    env,
    config,
    data,
    domain.certificate,
    domain.certificate,
  );
  Aspects.of(app).add(new AwsSolutionsChecks({ verbose: true }));
  return { data, domain, auth, web };
}

describe("Phase 1 infra — no domain", () => {
  it("has no Route53 records or ACM certificates", () => {
    const stacks = synthNoDomain();
    for (const stack of Object.values(stacks)) {
      const template = Template.fromStack(stack);
      expect(template.findResources("AWS::Route53::RecordSet")).toEqual({});
      expect(template.findResources("AWS::CertificateManager::Certificate")).toEqual({});
    }
  });

  it("requires Cognito MFA, ESSENTIALS plan, and PreTokenGenerationConfig V2_0", () => {
    const { auth } = synthNoDomain();
    const template = Template.fromStack(auth);
    template.hasResourceProperties("AWS::Cognito::UserPool", {
      MfaConfiguration: "ON",
      UserPoolTier: "ESSENTIALS",
    });
    template.hasResourceProperties("AWS::Cognito::UserPool", {
      LambdaConfig: Match.objectLike({
        PreTokenGenerationConfig: Match.objectLike({
          LambdaVersion: "V2_0",
        }),
      }),
    });
    const clients = template.findResources("AWS::Cognito::UserPoolClient");
    const client = Object.values(clients)[0] as {
      Properties: { WriteAttributes?: string[] };
    };
    const writeAttrs = client.Properties.WriteAttributes ?? [];
    expect(writeAttrs).not.toContain("custom:orgId");
  });

  it("encrypts buckets with CMK and blocks public access; table has PITR", () => {
    const { data, web } = synthNoDomain();
    const dataTemplate = Template.fromStack(data);
    dataTemplate.hasResourceProperties("AWS::DynamoDB::Table", {
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
    });
    dataTemplate.resourceCountIs("AWS::S3::Bucket", 2);
    const webTemplate = Template.fromStack(web);
    webTemplate.resourceCountIs("AWS::S3::Bucket", 1);
    for (const template of [dataTemplate, webTemplate]) {
      const buckets = template.findResources("AWS::S3::Bucket");
      for (const bucket of Object.values(buckets)) {
        const props = (bucket as { Properties: Record<string, unknown> }).Properties;
        expect(props.BucketEncryption).toBeTruthy();
        expect(props.PublicAccessBlockConfiguration).toEqual({
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        });
      }
    }
  });

  it("API Lambda uses bundled asset code, not ZipFile inline stub", () => {
    const { api, auth } = synthNoDomain();
    const apiTemplate = Template.fromStack(api);
    const authTemplate = Template.fromStack(auth);
    const apiFns = apiTemplate.findResources("AWS::Lambda::Function");
    const apiHandler = Object.values(apiFns).find((resource) => {
      const props = (resource as { Properties: { Handler?: string; Code?: { ZipFile?: string } } })
        .Properties;
      return props.Handler?.includes("handler");
    }) as { Properties: { Code?: { ZipFile?: string; S3Key?: string } } };
    expect(apiHandler.Properties.Code?.ZipFile).toBeUndefined();
    expect(apiHandler.Properties.Code?.S3Key ?? apiHandler.Properties.Code).toBeTruthy();

    const authFns = authTemplate.findResources("AWS::Lambda::Function");
    for (const resource of Object.values(authFns)) {
      const props = (resource as { Properties: { Code?: { ZipFile?: string } } }).Properties;
      expect(props.Code?.ZipFile).toBeUndefined();
    }
  });

  it("GitHub OIDC trust is main-only and policy is CDK bootstrap AssumeRole", () => {
    const { oidc } = synthNoDomain();
    const template = Template.fromStack(oidc);
    template.hasResourceProperties("AWS::IAM::Role", {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Condition: Match.objectLike({
              StringEquals: Match.objectLike({
                "token.actions.githubusercontent.com:sub":
                  "repo:pudme/aidsentry:ref:refs/heads/main",
              }),
            }),
          }),
        ]),
      },
    });
    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: "sts:AssumeRole",
            Resource: Match.stringLikeRegexp("cdk-hnb659fds-\\*"),
          }),
        ]),
      },
    });
  });

  it("prod OIDC trust uses environment:prod", () => {
    const app = new cdk.App();
    const env = { account: "000000000000", region: "us-east-1" };
    const oidc = new GithubOidcStack(app, "OidcProd", {
      env,
      config: { ...baseConfig, stage: "prod" },
    });
    const template = Template.fromStack(oidc);
    template.hasResourceProperties("AWS::IAM::Role", {
      AssumeRolePolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Condition: Match.objectLike({
              StringLike: Match.objectLike({
                "token.actions.githubusercontent.com:sub": "repo:pudme/aidsentry:environment:prod",
              }),
            }),
          }),
        ]),
      },
    });
  });

  it("no SSM::Parameter in any stack holds the unsubscribe signing secret", () => {
    for (const stacks of [synthNoDomain(), synthWithDomain()]) {
      for (const stack of Object.values(stacks)) {
        const params = Template.fromStack(stack).findResources("AWS::SSM::Parameter");
        for (const [logicalId, resource] of Object.entries(params)) {
          const blob = JSON.stringify({ logicalId, resource }).toLowerCase();
          expect(blob, `${stack.stackName}/${logicalId}`).not.toContain("signingsecret");
          expect(blob, `${stack.stackName}/${logicalId}`).not.toContain("signing_secret");
        }
      }
    }
  });

  it("API reads the signing secret by exact ARN and decrypts only via SSM with aws/ssm", () => {
    const { api } = synthNoDomain();
    const template = Template.fromStack(api);
    const secretArn = {
      "Fn::Join": [
        "",
        [
          "arn:",
          { Ref: "AWS::Partition" },
          ":ssm:us-east-1:000000000000:parameter/aidsentry/dev/unsubscribeSigningSecret",
        ],
      ],
    };
    template.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Sid: "ReadUnsubscribeSigningSecret",
            Action: "ssm:GetParameter",
            Effect: "Allow",
            Resource: secretArn,
          }),
          Match.objectLike({
            Sid: "DecryptUnsubscribeSigningSecret",
            Action: "kms:Decrypt",
            Condition: {
              StringEquals: {
                "kms:ViaService": "ssm.us-east-1.amazonaws.com",
                "kms:EncryptionContext:PARAMETER_ARN": secretArn,
              },
              "ForAnyValue:StringEquals": { "kms:ResourceAliases": "alias/aws/ssm" },
            },
          }),
        ]),
      },
    });
    const policies = JSON.stringify(template.findResources("AWS::IAM::Policy"));
    expect(policies).not.toMatch(/unsubscribeSigningSecret[^"]*\*/);
  });

  it("/api/* forwards CloudFront-Viewer-Address and not all viewer headers", () => {
    const { web } = synthNoDomain();
    const template = Template.fromStack(web);
    template.hasResourceProperties("AWS::CloudFront::OriginRequestPolicy", {
      OriginRequestPolicyConfig: Match.objectLike({
        HeadersConfig: {
          HeaderBehavior: "whitelist",
          Headers: Match.arrayWith(["CloudFront-Viewer-Address", "Sec-Fetch-Site"]),
        },
      }),
    });
    const policyJson = JSON.stringify(
      template.findResources("AWS::CloudFront::OriginRequestPolicy"),
    );
    expect(policyJson.toLowerCase()).not.toContain("x-forwarded-for");
  });

  it("table has a TTL attribute for rate-limit counters", () => {
    const { data } = synthNoDomain();
    Template.fromStack(data).hasResourceProperties("AWS::DynamoDB::Table", {
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
    });
  });

  it("has no unsuppressed cdk-nag AwsSolutions errors", () => {
    const stacks = synthNoDomain();
    for (const stack of Object.values(stacks)) {
      const errors = Annotations.fromStack(stack).findError(
        "*",
        Match.stringLikeRegexp("AwsSolutions-"),
      );
      expect(errors, stack.stackName).toHaveLength(0);
    }
  });
});

describe("Phase 1 infra — with domain", () => {
  it("creates cert, aliases, Cognito custom domain, SES DKIM/SPF/DMARC records", () => {
    const { domain, auth, web } = synthWithDomain();
    const domainTemplate = Template.fromStack(domain);
    domainTemplate.resourceCountIs("AWS::CertificateManager::Certificate", 1);
    domainTemplate.hasResourceProperties("AWS::SES::EmailIdentity", Match.anyValue());
    const records = domainTemplate.findResources("AWS::Route53::RecordSet");
    const recordJson = JSON.stringify(records);
    expect(recordJson.toLowerCase()).toContain("dmarc");
    expect(recordJson.toLowerCase()).toContain("spf");

    const authTemplate = Template.fromStack(auth);
    authTemplate.hasResourceProperties("AWS::Cognito::UserPoolDomain", {
      CustomDomainConfig: Match.objectLike({
        CertificateArn: Match.anyValue(),
      }),
    });

    const webTemplate = Template.fromStack(web);
    webTemplate.hasResourceProperties("AWS::CloudFront::Distribution", {
      DistributionConfig: Match.objectLike({
        Aliases: Match.arrayWith(["example.test", "www.example.test"]),
      }),
    });
    expect(
      Object.keys(webTemplate.findResources("AWS::Route53::RecordSet")).length,
    ).toBeGreaterThan(0);
  });
});

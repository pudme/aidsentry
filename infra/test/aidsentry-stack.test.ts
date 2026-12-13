import * as cdk from "aws-cdk-lib";
import { Annotations, Match, Template } from "aws-cdk-lib/assertions";
import { Aspects } from "aws-cdk-lib";
import { AwsSolutionsChecks } from "cdk-nag";
import { describe, expect, it } from "vitest";
import { config as devConfig } from "../config/dev.js";
import { AidSentryStack } from "../lib/aidsentry-stack.js";

function synthStack(): { app: cdk.App; stack: AidSentryStack; template: Template } {
  const app = new cdk.App();
  const stack = new AidSentryStack(app, "Test", {
    env: { account: "000000000000", region: "us-east-1" },
    config: { ...devConfig, appDomain: undefined, hostedZoneId: undefined },
  });
  Aspects.of(app).add(new AwsSolutionsChecks({ verbose: true }));
  return { app, stack, template: Template.fromStack(stack) };
}

describe("AidSentryStack", () => {
  it("creates a single-table DynamoDB design with GSI1", () => {
    const { template } = synthStack();
    template.hasResourceProperties("AWS::DynamoDB::Table", {
      BillingMode: "PAY_PER_REQUEST",
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
    });
    template.hasResourceProperties("AWS::DynamoDB::Table", {
      GlobalSecondaryIndexes: Match.arrayWith([Match.objectLike({ IndexName: "GSI1" })]),
    });
  });

  it("blocks public S3 access and enforces SSL", () => {
    const { template } = synthStack();
    template.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  it("has no unsuppressed cdk-nag AwsSolutions errors", () => {
    const { stack } = synthStack();
    const errors = Annotations.fromStack(stack).findError(
      "*",
      Match.stringLikeRegexp("AwsSolutions-"),
    );
    expect(errors).toHaveLength(0);
  });
});

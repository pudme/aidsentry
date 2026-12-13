import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as kms from "aws-cdk-lib/aws-kms";
import * as s3 from "aws-cdk-lib/aws-s3";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface AidSentryStackProps extends cdk.StackProps {
  config: StageConfig;
}

/**
 * Phase 0 skeleton: data plane foundations that must synth without a real account.
 * Auth, API, CloudFront, and SES land in later phases.
 */
export class AidSentryStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: AidSentryStackProps) {
    super(scope, id, props);

    const { config } = props;
    const isProd = config.stage === "prod";

    const key = new kms.Key(this, "DataKey", {
      enableKeyRotation: true,
      alias: `aidsentry-${config.stage}-data`,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    const table = new dynamodb.Table(this, "MainTable", {
      tableName: `aidsentry-${config.stage}`,
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.CUSTOMER_MANAGED,
      encryptionKey: key,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });

    table.addGlobalSecondaryIndex({
      indexName: "GSI1",
      partitionKey: { name: "GSI1PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "GSI1SK", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const evidenceBucket = new s3.Bucket(this, "EvidenceBucket", {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: key,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !isProd,
    });

    new cdk.CfnOutput(this, "TableName", { value: table.tableName });
    new cdk.CfnOutput(this, "EvidenceBucketName", { value: evidenceBucket.bucketName });
    new cdk.CfnOutput(this, "HasCustomDomain", {
      value: config.appDomain ? "true" : "false",
    });

    NagSuppressions.addResourceSuppressions(
      evidenceBucket,
      [
        {
          id: "AwsSolutions-S1",
          reason:
            "Phase 0 skeleton omits a dedicated access-logs bucket to stay under the cheap-by-default budget; add server access logging before first deploy.",
        },
      ],
      true,
    );
  }
}

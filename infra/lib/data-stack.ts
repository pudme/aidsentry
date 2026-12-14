import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as kms from "aws-cdk-lib/aws-kms";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface DataStackProps extends cdk.StackProps {
  config: StageConfig;
}

export class DataStack extends cdk.Stack {
  readonly key: kms.Key;
  readonly table: dynamodb.Table;
  readonly evidenceBucket: s3.Bucket;
  readonly documentsBucket: s3.Bucket;
  readonly fromEmailParamName: string;
  readonly supportEmailParamName: string;
  readonly appUrlParamName: string;
  readonly unsubscribeSigningSecretParamName: string;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);
    const { config } = props;
    const isProd = config.stage === "prod";
    const removal = isProd ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY;

    this.appUrlParamName = `/aidsentry/${config.stage}/appUrl`;
    this.fromEmailParamName = `/aidsentry/${config.stage}/fromEmail`;
    this.supportEmailParamName = `/aidsentry/${config.stage}/supportEmail`;
    this.unsubscribeSigningSecretParamName = `/aidsentry/${config.stage}/unsubscribeSigningSecret`;

    // Values must be set for real deploys (FROM_EMAIL/SUPPORT_EMAIL env or console).
    // "unset" makes loadColdStartConfig fail closed until operators fill them in.
    new ssm.StringParameter(this, "FromEmailParam", {
      parameterName: this.fromEmailParamName,
      stringValue: config.fromEmail ?? "unset",
      description: "Transactional From address for AidSentry SES",
    });
    new ssm.StringParameter(this, "SupportEmailParam", {
      parameterName: this.supportEmailParamName,
      stringValue: config.supportEmail ?? "unset",
      description: "Support inbox shown in product copy",
    });
    // The unsubscribe signing secret is deliberately NOT created here: CloudFormation cannot
    // create SecureString parameters, and a String parameter would put the secret in the
    // template. Operators create it out of band (docs/first-deploy-checklist.md).

    this.key = new kms.Key(this, "DataKey", {
      enableKeyRotation: true,
      alias: `aidsentry-${config.stage}-data`,
      removalPolicy: removal,
    });

    this.table = new dynamodb.Table(this, "MainTable", {
      tableName: `aidsentry-${config.stage}`,
      partitionKey: { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.CUSTOMER_MANAGED,
      encryptionKey: this.key,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: isProd,
      removalPolicy: removal,
      // Only rate-limit counters set `ttl`.
      timeToLiveAttribute: "ttl",
    });
    this.table.addGlobalSecondaryIndex({
      indexName: "GSI1",
      partitionKey: { name: "GSI1PK", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "GSI1SK", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    const bucketProps: s3.BucketProps = {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: this.key,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      versioned: true,
      removalPolicy: removal,
      autoDeleteObjects: !isProd,
    };

    this.evidenceBucket = new s3.Bucket(this, "EvidenceBucket", bucketProps);
    this.documentsBucket = new s3.Bucket(this, "DocumentsBucket", bucketProps);

    for (const bucket of [this.evidenceBucket, this.documentsBucket]) {
      NagSuppressions.addResourceSuppressions(
        bucket,
        [
          {
            id: "AwsSolutions-S1",
            reason:
              "Access logging bucket omitted to stay under cheap-by-default budget; enable before first production deploy.",
          },
        ],
        true,
      );
    }
  }
}

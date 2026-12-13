import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwIntegrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as apigwAuthorizers from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as s3 from "aws-cdk-lib/aws-s3";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface ApiStackProps extends cdk.StackProps {
  config: StageConfig;
  table: dynamodb.ITable;
  evidenceBucket: s3.IBucket;
  documentsBucket: s3.IBucket;
  userPool: cognito.IUserPool;
  userPoolClient: cognito.IUserPoolClient;
}

export class ApiStack extends cdk.Stack {
  readonly httpApi: apigwv2.HttpApi;
  readonly apiFunction: lambda.Function;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { config } = props;

    this.apiFunction = new lambda.Function(this, "ApiHandler", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      environment: {
        AIDSENTRY_MODE: "aws",
        TABLE_NAME: props.table.tableName,
        EVIDENCE_BUCKET: props.evidenceBucket.bucketName,
        DOCUMENTS_BUCKET: props.documentsBucket.bucketName,
        STAGE: config.stage,
        FROM_EMAIL_PARAM: `/aidsentry/${config.stage}/fromEmail`,
        SUPPORT_EMAIL_PARAM: `/aidsentry/${config.stage}/supportEmail`,
      },
      code: lambda.Code.fromInline(`
exports.handler = async () => ({
  statusCode: 501,
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    error: {
      code: "NOT_IMPLEMENTED",
      message: "API handler packaging lands with deploy; local mode uses services/api",
    },
  }),
});
`),
    });

    props.table.grantReadWriteData(this.apiFunction);
    props.evidenceBucket.grantReadWrite(this.apiFunction);
    props.documentsBucket.grantReadWrite(this.apiFunction);

    const issuer = `https://cognito-idp.${this.region}.amazonaws.com/${props.userPool.userPoolId}`;
    const authorizer = new apigwAuthorizers.HttpJwtAuthorizer("CognitoAuthorizer", issuer, {
      jwtAudience: [props.userPoolClient.userPoolClientId],
    });

    this.httpApi = new apigwv2.HttpApi(this, "HttpApi", {
      apiName: `aidsentry-${config.stage}`,
      createDefaultStage: true,
    });

    const integration = new apigwIntegrations.HttpLambdaIntegration(
      "ApiIntegration",
      this.apiFunction,
    );

    this.httpApi.addRoutes({
      path: "/api/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
      authorizer,
    });
    this.httpApi.addRoutes({
      path: "/api/health",
      methods: [apigwv2.HttpMethod.GET],
      integration,
    });
    this.httpApi.addRoutes({
      path: "/api/auth/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });
    this.httpApi.addRoutes({
      path: "/api/stripe/webhook",
      methods: [apigwv2.HttpMethod.POST],
      integration,
    });

    NagSuppressions.addResourceSuppressions(
      this.apiFunction,
      [
        {
          id: "AwsSolutions-IAM4",
          reason:
            "API Lambda uses AWS managed basic execution role plus least-privilege grants on table/buckets.",
          appliesTo: [
            "Policy::arn:<AWS::Partition>:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
          ],
        },
        {
          id: "AwsSolutions-IAM5",
          reason:
            "DynamoDB/S3 SDK grants include index and object wildcards required by grantReadWriteData/grantReadWrite; scoped to this table and buckets only.",
        },
        {
          id: "AwsSolutions-L1",
          reason: "Pinned to Node.js 22 explicitly.",
        },
      ],
      true,
    );

    NagSuppressions.addStackSuppressions(this, [
      {
        id: "AwsSolutions-APIG1",
        reason:
          "HTTP API access logs deferred for cheap-by-default; enable in first-deploy checklist.",
      },
      {
        id: "AwsSolutions-APIG4",
        reason:
          "Public auth and health routes intentionally unauthenticated; JWT authorizer on tenant routes.",
      },
    ]);
  }
}

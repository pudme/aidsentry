import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwIntegrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as apigwAuthorizers from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction } from "aws-cdk-lib/aws-lambda-nodejs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as ssm from "aws-cdk-lib/aws-ssm";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

const here = path.dirname(fileURLToPath(import.meta.url));

export interface ApiStackProps extends cdk.StackProps {
  config: StageConfig;
  table: dynamodb.ITable;
  evidenceBucket: s3.IBucket;
  documentsBucket: s3.IBucket;
  userPool: cognito.IUserPool;
  userPoolClient: cognito.IUserPoolClient;
  appUrlParamName: string;
  fromEmailParamName: string;
  supportEmailParamName: string;
  unsubscribeSigningSecretParamName: string;
}

export class ApiStack extends cdk.Stack {
  readonly httpApi: apigwv2.HttpApi;
  readonly apiFunction: NodejsFunction;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { config } = props;

    const repoRoot = path.join(here, "../..");
    this.apiFunction = new NodejsFunction(this, "ApiHandler", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      entry: path.join(repoRoot, "services/api/src/lambda.ts"),
      handler: "handler",
      memorySize: 256,
      timeout: cdk.Duration.seconds(15),
      projectRoot: repoRoot,
      depsLockFilePath: path.join(repoRoot, "pnpm-lock.yaml"),
      environment: {
        AIDSENTRY_MODE: "aws",
        TABLE_NAME: props.table.tableName,
        EVIDENCE_BUCKET: props.evidenceBucket.bucketName,
        DOCUMENTS_BUCKET: props.documentsBucket.bucketName,
        USER_POOL_ID: props.userPool.userPoolId,
        USER_POOL_CLIENT_ID: props.userPoolClient.userPoolClientId,
        STAGE: config.stage,
        APP_URL_PARAM: props.appUrlParamName,
        FROM_EMAIL_PARAM: props.fromEmailParamName,
        SUPPORT_EMAIL_PARAM: props.supportEmailParamName,
        UNSUBSCRIBE_SIGNING_SECRET_PARAM: props.unsubscribeSigningSecretParamName,
        ADMIN_EMAILS: (props.config.adminEmails ?? []).join(","),
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node22",
        forceDockerBundling: false,
      },
    });

    props.table.grantReadWriteData(this.apiFunction);
    props.evidenceBucket.grantReadWrite(this.apiFunction);
    props.documentsBucket.grantReadWrite(this.apiFunction);
    props.userPool.grant(
      this.apiFunction,
      "cognito-idp:AdminCreateUser",
      "cognito-idp:AdminAddUserToGroup",
      "cognito-idp:AdminUpdateUserAttributes",
      "cognito-idp:AdminGetUser",
    );

    for (const name of [
      props.appUrlParamName,
      props.fromEmailParamName,
      props.supportEmailParamName,
    ]) {
      const param = ssm.StringParameter.fromStringParameterName(
        this,
        `Param${name.replace(/[^a-zA-Z0-9]/g, "")}`,
        name,
      );
      param.grantRead(this.apiFunction);
    }

    // SecureString created by the operator (never by CDK). Exact-ARN GetParameter only, plus
    // Decrypt on the AWS-managed aws/ssm key and only when SSM calls KMS for this parameter.
    const signingSecretArn = cdk.Stack.of(this).formatArn({
      service: "ssm",
      resource: "parameter",
      resourceName: props.unsubscribeSigningSecretParamName.replace(/^\//, ""),
    });
    this.apiFunction.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "ReadUnsubscribeSigningSecret",
        actions: ["ssm:GetParameter"],
        resources: [signingSecretArn],
      }),
    );
    this.apiFunction.addToRolePolicy(
      new iam.PolicyStatement({
        sid: "DecryptUnsubscribeSigningSecret",
        actions: ["kms:Decrypt"],
        resources: [
          cdk.Stack.of(this).formatArn({ service: "kms", resource: "key", resourceName: "*" }),
        ],
        conditions: {
          StringEquals: {
            "kms:ViaService": `ssm.${cdk.Stack.of(this).region}.amazonaws.com`,
            "kms:EncryptionContext:PARAMETER_ARN": signingSecretArn,
          },
          "ForAnyValue:StringEquals": { "kms:ResourceAliases": "alias/aws/ssm" },
        },
      }),
    );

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
      path: "/api/public/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });
    this.httpApi.addRoutes({
      path: "/api/auth/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });
    this.httpApi.addRoutes({
      path: "/api/org/bootstrap",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer,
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
            "API Lambda uses AWS managed basic execution role plus least-privilege grants on table/buckets/Cognito/SSM.",
          appliesTo: [
            "Policy::arn:<AWS::Partition>:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole",
          ],
        },
        {
          id: "AwsSolutions-IAM5",
          reason:
            "DynamoDB/S3 SDK grants include index and object wildcards required by grantReadWriteData/grantReadWrite; scoped to this table and buckets only. kms:Decrypt uses key/* because the aws/ssm key ID is account-specific; it is pinned by kms:ResourceAliases=alias/aws/ssm, kms:ViaService=ssm and the signing-secret PARAMETER_ARN encryption context.",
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

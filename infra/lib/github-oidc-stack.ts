import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface GithubOidcStackProps extends cdk.StackProps {
  config: StageConfig;
}

/**
 * Deploy role assumed by GitHub Actions via OIDC, scoped to pudme/aidsentry.
 */
export class GithubOidcStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: GithubOidcStackProps) {
    super(scope, id, props);

    const provider = new iam.OpenIdConnectProvider(this, "GithubProvider", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    const role = new iam.Role(this, "GithubDeployRole", {
      roleName: `aidsentry-${props.config.stage}-github-deploy`,
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, {
        StringEquals: {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
        },
        StringLike: {
          "token.actions.githubusercontent.com:sub": "repo:pudme/aidsentry:*",
        },
      }),
      description: "GitHub Actions deploy role for pudme/aidsentry only",
    });

    role.addToPolicy(
      new iam.PolicyStatement({
        actions: [
          "cloudformation:*",
          "ssm:GetParameter",
          "ssm:GetParameters",
          "s3:*",
          "lambda:*",
          "apigateway:*",
          "cloudfront:*",
          "cognito-idp:*",
          "dynamodb:*",
          "kms:Decrypt",
          "kms:Encrypt",
          "kms:GenerateDataKey*",
          "kms:DescribeKey",
          "iam:PassRole",
          "logs:*",
          "sns:*",
          "budgets:*",
          "ses:*",
          "acm:*",
          "route53:*",
        ],
        resources: ["*"],
      }),
    );

    new cdk.CfnOutput(this, "DeployRoleArn", { value: role.roleArn });

    NagSuppressions.addResourceSuppressions(
      role,
      [
        {
          id: "AwsSolutions-IAM5",
          reason:
            "Deploy role intentionally broad for CDK deploy of this app only; trust policy is locked to repo:pudme/aidsentry:*. Narrow after first deploy.",
        },
      ],
      true,
    );
  }
}

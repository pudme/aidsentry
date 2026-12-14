import * as cdk from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import { NagSuppressions } from "cdk-nag";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface GithubOidcStackProps extends cdk.StackProps {
  config: StageConfig;
}

/**
 * Deploy role assumed by GitHub Actions via OIDC.
 * Trust is limited to main (and environment:prod for prod). Permissions are only
 * sts:AssumeRole on the CDK bootstrap roles (cdk-hnb659fds-*).
 */
export class GithubOidcStack extends cdk.Stack {
  readonly deployRole: iam.Role;

  constructor(scope: Construct, id: string, props: GithubOidcStackProps) {
    super(scope, id, props);

    const provider = new iam.OpenIdConnectProvider(this, "GithubProvider", {
      url: "https://token.actions.githubusercontent.com",
      clientIds: ["sts.amazonaws.com"],
    });

    const conditions: Record<string, Record<string, string>> = {
      StringEquals: {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      },
    };

    if (props.config.stage === "prod") {
      conditions.StringLike = {
        "token.actions.githubusercontent.com:sub": "repo:pudme/aidsentry:environment:prod",
      };
    } else {
      conditions.StringEquals = {
        ...conditions.StringEquals,
        "token.actions.githubusercontent.com:sub": "repo:pudme/aidsentry:ref:refs/heads/main",
      };
    }

    this.deployRole = new iam.Role(this, "GithubDeployRole", {
      roleName: `aidsentry-${props.config.stage}-github-deploy`,
      assumedBy: new iam.WebIdentityPrincipal(provider.openIdConnectProviderArn, conditions),
      description: "GitHub Actions deploy role for pudme/aidsentry (CDK bootstrap assume only)",
    });

    this.deployRole.addToPolicy(
      new iam.PolicyStatement({
        sid: "AssumeCdkBootstrapRoles",
        actions: ["sts:AssumeRole"],
        resources: [`arn:aws:iam::${this.account}:role/cdk-hnb659fds-*`],
      }),
    );

    new cdk.CfnOutput(this, "DeployRoleArn", { value: this.deployRole.roleArn });

    NagSuppressions.addResourceSuppressions(
      this.deployRole,
      [
        {
          id: "AwsSolutions-IAM5",
          reason:
            "sts:AssumeRole is intentionally limited to the CDK bootstrap role family cdk-hnb659fds-* for this account only.",
        },
      ],
      true,
    );
  }
}

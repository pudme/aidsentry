#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { Aspects } from "aws-cdk-lib";
import { AwsSolutionsChecks } from "cdk-nag";
import { config as devConfig } from "../config/dev.js";
import { ApiStack } from "../lib/api-stack.js";
import { AuthStack } from "../lib/auth-stack.js";
import { DataStack } from "../lib/data-stack.js";
import { DomainStack } from "../lib/domain-stack.js";
import { GithubOidcStack } from "../lib/github-oidc-stack.js";
import { OpsStack } from "../lib/ops-stack.js";
import { WebStack } from "../lib/web-stack.js";

const app = new cdk.App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT ?? "000000000000",
  region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
};

const config = {
  ...devConfig,
  appDomain: process.env.APP_DOMAIN || devConfig.appDomain,
  hostedZoneId: process.env.HOSTED_ZONE_ID || devConfig.hostedZoneId,
  fromEmail: process.env.FROM_EMAIL || devConfig.fromEmail,
  supportEmail: process.env.SUPPORT_EMAIL || devConfig.supportEmail,
};

const hasDomain = Boolean(config.appDomain && config.hostedZoneId);

const data = new DataStack(app, `AidSentry-Data-${config.stage}`, { env, config });

const domain = hasDomain
  ? new DomainStack(app, `AidSentry-Domain-${config.stage}`, { env, config })
  : undefined;

const auth = new AuthStack(app, `AidSentry-Auth-${config.stage}`, {
  env,
  config,
  table: data.table,
  authCertificate: domain?.certificate,
  appUrlParamName: data.appUrlParamName,
  fromEmailParamName: data.fromEmailParamName,
  supportEmailParamName: data.supportEmailParamName,
});

const api = new ApiStack(app, `AidSentry-Api-${config.stage}`, {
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

new WebStack(app, `AidSentry-Web-${config.stage}`, {
  env,
  config,
  encryptionKey: data.key,
  httpApi: api.httpApi,
  userPool: auth.userPool,
  userPoolClient: auth.userPoolClient,
  userPoolDomain: auth.userPoolDomain,
  certificate: domain?.certificate,
  appUrlParamName: data.appUrlParamName,
  supportEmailParamName: data.supportEmailParamName,
});

new OpsStack(app, `AidSentry-Ops-${config.stage}`, {
  env,
  config,
  apiFunction: api.apiFunction,
  httpApi: api.httpApi,
});

new GithubOidcStack(app, `AidSentry-GithubOidc-${config.stage}`, { env, config });

Aspects.of(app).add(new AwsSolutionsChecks({ verbose: true }));

app.synth();

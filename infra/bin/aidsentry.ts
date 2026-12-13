#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { Aspects } from "aws-cdk-lib";
import { AwsSolutionsChecks } from "cdk-nag";
import { config as devConfig } from "../config/dev.js";
import { AidSentryStack } from "../lib/aidsentry-stack.js";

const app = new cdk.App();

// Dummy env for synth-only verification. Never requires a real AWS account.
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT ?? "000000000000",
  region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
};

new AidSentryStack(app, `AidSentry-${devConfig.stage}`, {
  env,
  config: devConfig,
  description: "AidSentry Phase 0 skeleton (synth-only)",
});

Aspects.of(app).add(new AwsSolutionsChecks({ verbose: true }));

app.synth();

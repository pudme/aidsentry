import * as cdk from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as cloudwatch_actions from "aws-cdk-lib/aws-cloudwatch-actions";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as sns from "aws-cdk-lib/aws-sns";
import * as subscriptions from "aws-cdk-lib/aws-sns-subscriptions";
import type { Construct } from "constructs";
import type { StageConfig } from "../config/types.js";

export interface OpsStackProps extends cdk.StackProps {
  config: StageConfig;
  apiFunction: lambda.IFunction;
  httpApi: apigwv2.IHttpApi;
}

export class OpsStack extends cdk.Stack {
  readonly alarmTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: OpsStackProps) {
    super(scope, id, props);
    const { config } = props;

    this.alarmTopic = new sns.Topic(this, "AlarmTopic", {
      displayName: `aidsentry-${config.stage}-alarms`,
      masterKey: undefined,
      enforceSSL: true,
    });

    if (config.alarmEmail) {
      this.alarmTopic.addSubscription(new subscriptions.EmailSubscription(config.alarmEmail));
    }

    const alarmAction = new cloudwatch_actions.SnsAction(this.alarmTopic);

    new cloudwatch.Alarm(this, "LambdaErrors", {
      metric: props.apiFunction.metricErrors({ period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      alarmDescription: "API Lambda errors",
    }).addAlarmAction(alarmAction);

    // HTTP API execution metrics use ApiId dimension.
    const apiId = props.httpApi.apiId;
    new cloudwatch.Alarm(this, "Api5xx", {
      metric: new cloudwatch.Metric({
        namespace: "AWS/ApiGateway",
        metricName: "5xx",
        dimensionsMap: { ApiId: apiId },
        statistic: "Sum",
        period: cdk.Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new cloudwatch.Alarm(this, "ApiThrottles", {
      metric: new cloudwatch.Metric({
        namespace: "AWS/ApiGateway",
        metricName: "ThrottleCount",
        dimensionsMap: { ApiId: apiId },
        statistic: "Sum",
        period: cdk.Duration.minutes(5),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    for (const amount of [20, 50] as const) {
      new budgets.CfnBudget(this, `Budget${String(amount)}`, {
        budget: {
          budgetType: "COST",
          timeUnit: "MONTHLY",
          budgetLimit: { amount, unit: "USD" },
          budgetName: `aidsentry-${config.stage}-${String(amount)}`,
        },
        notificationsWithSubscribers: [
          {
            notification: {
              comparisonOperator: "GREATER_THAN",
              notificationType: "ACTUAL",
              threshold: 100,
              thresholdType: "PERCENTAGE",
            },
            subscribers: [
              {
                subscriptionType: "SNS",
                address: this.alarmTopic.topicArn,
              },
            ],
          },
        ],
      });
    }
  }
}

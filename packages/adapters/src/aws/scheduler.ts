import {
  CreateScheduleCommand,
  DeleteScheduleCommand,
  FlexibleTimeWindowMode,
  SchedulerClient,
  UpdateScheduleCommand,
} from "@aws-sdk/client-scheduler";
import type { ScheduleJobInput, Scheduler } from "@aidsentry/core";

export interface AwsEventBridgeSchedulerOptions {
  region?: string;
  targetArn: string;
  roleArn: string;
  groupName?: string;
  client?: SchedulerClient;
}

export class AwsEventBridgeScheduler implements Scheduler {
  private readonly client: SchedulerClient;
  private readonly targetArn: string;
  private readonly roleArn: string;
  private readonly groupName: string;

  constructor(options: AwsEventBridgeSchedulerOptions) {
    this.client = options.client ?? new SchedulerClient({ region: options.region ?? "us-east-1" });
    this.targetArn = options.targetArn;
    this.roleArn = options.roleArn;
    this.groupName = options.groupName ?? "default";
  }

  async upsertSchedule(input: ScheduleJobInput): Promise<void> {
    const params = {
      Name: input.name,
      GroupName: this.groupName,
      ScheduleExpression: input.scheduleExpression,
      FlexibleTimeWindow: { Mode: FlexibleTimeWindowMode.OFF },
      Target: {
        Arn: this.targetArn,
        RoleArn: this.roleArn,
        Input: JSON.stringify(input.payload),
      },
    };
    try {
      await this.client.send(new UpdateScheduleCommand(params));
    } catch {
      await this.client.send(new CreateScheduleCommand(params));
    }
  }

  async deleteSchedule(name: string): Promise<void> {
    await this.client.send(new DeleteScheduleCommand({ Name: name, GroupName: this.groupName }));
  }
}

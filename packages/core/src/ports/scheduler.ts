export interface ScheduleJobInput {
  name: string;
  scheduleExpression: string;
  payload: Record<string, unknown>;
}

export interface Scheduler {
  upsertSchedule(input: ScheduleJobInput): Promise<void>;
  deleteSchedule(name: string): Promise<void>;
}

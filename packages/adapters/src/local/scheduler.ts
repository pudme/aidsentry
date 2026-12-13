import type { ScheduleJobInput, Scheduler } from "@aidsentry/core";

export class LocalScheduler implements Scheduler {
  private readonly schedules = new Map<string, ScheduleJobInput>();

  async upsertSchedule(input: ScheduleJobInput): Promise<void> {
    this.schedules.set(input.name, input);
  }

  async deleteSchedule(name: string): Promise<void> {
    this.schedules.delete(name);
  }

  list(): ScheduleJobInput[] {
    return [...this.schedules.values()];
  }
}

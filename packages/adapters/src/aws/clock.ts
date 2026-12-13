import type { Clock } from "@aidsentry/core";

/** Same wall clock as local; kept for port symmetry in AWS mode. */
export class AwsSystemClock implements Clock {
  now(): Date {
    return new Date();
  }

  isoNow(): string {
    return this.now().toISOString();
  }
}

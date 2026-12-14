export interface StageConfig {
  stage: "dev" | "prod";
  appDomain?: string;
  hostedZoneId?: string;
  fromEmail?: string;
  supportEmail?: string;
  alarmEmail?: string;
  /** Allowlisted emails for /api/admin/* (comma-separated env ADMIN_EMAILS at synth). */
  adminEmails?: string[];
  enableWaf: boolean;
  stripeMode: "test" | "live";
}

export interface StageConfig {
  stage: "dev" | "prod";
  appDomain?: string;
  hostedZoneId?: string;
  fromEmail?: string;
  supportEmail?: string;
  alarmEmail?: string;
  enableWaf: boolean;
  stripeMode: "test" | "live";
}

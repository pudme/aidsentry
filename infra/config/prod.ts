import type { StageConfig } from "./types.js";

export const config: StageConfig = {
  stage: "prod",
  appDomain: process.env.APP_DOMAIN,
  hostedZoneId: process.env.HOSTED_ZONE_ID,
  fromEmail: process.env.FROM_EMAIL,
  supportEmail: process.env.SUPPORT_EMAIL,
  alarmEmail: process.env.ALARM_EMAIL,
  enableWaf: false,
  stripeMode: "live",
};

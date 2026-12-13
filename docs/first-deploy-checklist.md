# First deploy checklist

Items that can only be verified after cloud accounts exist. Not part of phase acceptance.

- [ ] AWS account + CDK bootstrap in `us-east-1`
- [ ] SSM SecureString parameters for Stripe secrets and JWT material
- [ ] SES identity (email or domain) moved out of sandbox
- [ ] Cognito hosted UI / custom domain smoke test
- [ ] Stripe webhook endpoint registered to `<APP_URL>/api/stripe/webhook`
- [ ] Enable `.github/workflows/deploy.yml` (`if: false` → real deploy job)
- [ ] Optional custom domain: set `APP_DOMAIN` + `HOSTED_ZONE_ID` and follow `docs/adding-the-domain.md` (added when domain stack lands)
- [ ] CloudWatch alarms → `ALARM_EMAIL`
- [ ] Confirm monthly AWS bill target (&lt; $25 at 0–50 customers) with Cost Explorer

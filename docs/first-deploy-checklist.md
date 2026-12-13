# First deploy checklist

Items that can only be verified after cloud accounts exist. Not part of phase acceptance.

- [ ] AWS account + CDK bootstrap in `us-east-1`
- [ ] GitHub OIDC deploy role trust confirmed for `pudme/aidsentry`
- [ ] SSM SecureString parameters for Stripe secrets
- [ ] SES identity (email or domain) moved out of sandbox
- [ ] Cognito hosted UI / custom domain smoke test + MFA enrollment
- [ ] Pre-token-generation Lambda sets `orgId`/`role` claims after signup
- [ ] CloudFront `/api/*` proxy to HTTP API (no CORS needed)
- [ ] Stripe webhook endpoint registered to `<APP_URL>/api/stripe/webhook`
- [ ] Enable `.github/workflows/deploy.yml` (`if: false` → real deploy job)
- [ ] Optional custom domain: set `APP_DOMAIN` + `HOSTED_ZONE_ID` and follow `docs/adding-the-domain.md`
- [ ] CloudWatch alarms → `ALARM_EMAIL`; confirm Budget alerts at $20 / $50
- [ ] Confirm monthly AWS bill target (&lt; $25 at 0–50 customers) with Cost Explorer

# First deploy checklist

Items that can only be verified after cloud accounts exist. Not part of phase acceptance.

- [ ] AWS account + CDK bootstrap in `us-east-1`
- [ ] GitHub OIDC deploy role trust confirmed for `pudme/aidsentry`
- [ ] SSM SecureString parameters for Stripe secrets
- [ ] Set SSM String params `/aidsentry/{stage}/fromEmail` and `/aidsentry/{stage}/supportEmail` (or pass `FROM_EMAIL` / `SUPPORT_EMAIL` at synth so DataStack seeds them). Leave neither as `unset` before serving traffic — Lambdas throw on cold start otherwise
- [ ] Set `/aidsentry/{stage}/unsubscribeSigningSecret` (or `UNSUBSCRIBE_SIGNING_SECRET` at synth) to a long random value
- [ ] Set `ADMIN_EMAILS` (comma-separated) for internal `/admin/leads` access
- [ ] Confirm `/aidsentry/{stage}/appUrl` after WebStack deploy (CloudFront URL or `https://{APP_DOMAIN}`)
- [ ] After Web deploy, regenerate `sitemap.xml` / `robots.txt` with production `APP_URL` (build script `apps/web/scripts/write-seo-files.mjs`)
- [ ] SES identity (email or domain) moved out of sandbox; verify From address matches `fromEmail` SSM
- [ ] Cognito hosted UI / custom domain smoke test + MFA enrollment
- [ ] Pre-token-generation V2_0 puts `orgId`/`role` on **access** and ID tokens after signup/bootstrap
- [ ] CloudFront `/api/*` proxy to HTTP API (no CORS needed)
- [ ] Stripe webhook endpoint registered to `<APP_URL>/api/stripe/webhook`
- [ ] Enable `.github/workflows/deploy.yml` (`if: false` → real deploy job)
- [ ] Optional custom domain: set `APP_DOMAIN` + `HOSTED_ZONE_ID` and follow `docs/adding-the-domain.md`
- [ ] CloudWatch alarms → `ALARM_EMAIL`; confirm Budget alerts at $20 / $50
- [ ] Confirm monthly AWS bill target (&lt; $25 at 0–50 customers) with Cost Explorer

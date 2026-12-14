# First deploy checklist

Items that can only be verified after cloud accounts exist. Not part of phase acceptance.

- [ ] AWS account + CDK bootstrap in `us-east-1`
- [ ] GitHub OIDC deploy role trust confirmed for `pudme/aidsentry`
- [ ] SSM SecureString parameters for Stripe secrets
- [ ] Set SSM String params `/aidsentry/{stage}/fromEmail` and `/aidsentry/{stage}/supportEmail` (or pass `FROM_EMAIL` / `SUPPORT_EMAIL` at synth so DataStack seeds them). Leave neither as `unset` before serving traffic — Lambdas throw on cold start otherwise
- [ ] **Create the unsubscribe signing secret by hand** (CDK never creates it, so it never appears in a template or in git). SecureString, encrypted with the AWS-managed `aws/ssm` key (the default when `--key-id` is omitted; the API role may only decrypt via SSM with that key):

  ```bash
  STAGE=dev   # or prod
  aws ssm put-parameter \
    --name "/aidsentry/${STAGE}/unsubscribeSigningSecret" \
    --type SecureString \
    --value "$(openssl rand -base64 48)" \
    --region us-east-1
  ```

  Rotating it (`--overwrite`) invalidates every unsubscribe link already sent; the API picks up the new value on the next Lambda cold start.

- [ ] Set `ADMIN_EMAILS` (comma-separated) for internal `/admin/leads` access
- [ ] Confirm `/aidsentry/{stage}/appUrl` after WebStack deploy (CloudFront URL or `https://{APP_DOMAIN}`)
- [ ] After Web deploy, regenerate `sitemap.xml` / `robots.txt` with production `APP_URL` (build script `apps/web/scripts/write-seo-files.mjs`)
- [ ] SES identity (email or domain) moved out of sandbox; verify From address matches `fromEmail` SSM
- [ ] Cognito hosted UI / custom domain smoke test + MFA enrollment
- [ ] Pre-token-generation V2_0 puts `orgId`/`role` on **access** and ID tokens after signup/bootstrap
- [ ] CloudFront `/api/*` proxy to HTTP API (no CORS needed). Smoke test: rate-limit items in DynamoDB (`PK = RATELIMIT#quiz`) are keyed by your real IP, not by anything you send in `X-Forwarded-For`
- [ ] Send a test quiz report and confirm Gmail shows the native "Unsubscribe" link (RFC 8058 `List-Unsubscribe-Post`)
- [ ] Stripe webhook endpoint registered to `<APP_URL>/api/stripe/webhook`
- [ ] Enable `.github/workflows/deploy.yml` (`if: false` → real deploy job)
- [ ] Optional custom domain: set `APP_DOMAIN` + `HOSTED_ZONE_ID` and follow `docs/adding-the-domain.md`
- [ ] CloudWatch alarms → `ALARM_EMAIL`; confirm Budget alerts at $20 / $50
- [ ] Confirm monthly AWS bill target (&lt; $25 at 0–50 customers) with Cost Explorer

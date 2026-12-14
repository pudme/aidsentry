# Adding the custom domain

Domain is configuration. Leave `APP_DOMAIN` unset to use the CloudFront default URL and Cognito prefix domain.

## When you are ready

1. Create a Route 53 hosted zone for the apex domain.
2. Set deploy-time env vars (never commit real values):
   - `APP_DOMAIN` — apex, e.g. your production hostname
   - `HOSTED_ZONE_ID` — the hosted zone id
   - `FROM_EMAIL` / `SUPPORT_EMAIL` / `ALARM_EMAIL`
3. Redeploy. CDK will create:
   - ACM certificate (apex, `www`, `auth`) DNS-validated
   - CloudFront aliases + Route 53 records
   - Cognito custom domain `auth.<APP_DOMAIN>`
   - SES domain identity + DKIM CNAMEs + custom MAIL FROM + SPF + DMARC `p=quarantine`
   - `www` → apex redirect
4. Set `APP_URL=https://<APP_DOMAIN>` for Stripe webhook path `<APP_URL>/api/stripe/webhook`.

## Verification (after first deploy)

See `docs/first-deploy-checklist.md`. Domain DNS and SES production access cannot be proven in Phase CI.

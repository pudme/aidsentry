# Threat model (Phase 0)

One-page STRIDE sketch for the AidSentry MVP. Updated each phase.

| Asset                               | Spoofing              | Tampering                  | Repudiation         | Info disclosure          | DoS                   | Elevation                |
| ----------------------------------- | --------------------- | -------------------------- | ------------------- | ------------------------ | --------------------- | ------------------------ |
| Tenant data (org-prefixed DynamoDB) | JWT orgId forged      | Cross-tenant writes        | Missing audit log   | Wrong org query          | Hot partition / abuse | Role escalation          |
| Evidence files                      | Stolen presign URL    | Object overwrite           | No upload audit     | Public bucket / open URL | Large uploads         | Path escape across orgs  |
| Auth tokens                         | Local JWT secret leak | Token reuse                | No refresh rotation | Tokens in logs           | Login brute force     | custom:orgId writable    |
| Stripe webhooks                     | Unsigned events       | Replay                     | Missing idempotency | Price IDs from client    | Flooded webhook       | Plan upgrade without pay |
| Generated docs                      | N/A                   | Template/answer hash drift | No approval trail   | Student PII in free text | Render storms         | N/A                      |
| Public quiz / leads                 | Bot signup            | Answer mutation            | Consent missing     | Lead email dump          | Form spam             | N/A                      |

## Phase 0 mitigations in place

- Port/adapters boundary so AWS never runs in local mode by accident.
- Security headers on local API and Vite.
- Cross-site write refusal when `Sec-Fetch-Site` is present and not `same-origin`/`none`.
- In-memory DB test proving org A keys cannot read org B items.
- CDK skeleton: CMK, DynamoDB PITR, S3 BPA + SSL, cdk-nag AwsSolutions.

## Explicit non-goals this phase

- Cognito pool, API Gateway, CloudFront, SES identities (later phases).
- Real Stripe / Turnstile / WAF (flags off / fixtures only).

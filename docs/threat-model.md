# Threat model (Phase 2)

One-page STRIDE sketch. Updated each phase. Phase 2 adds a public quiz, lead capture, and signed unsubscribe links.

| Asset           | Spoofing              | Tampering                  | Repudiation         | Info disclosure   | DoS               | Elevation                       |
| --------------- | --------------------- | -------------------------- | ------------------- | ----------------- | ----------------- | ------------------------------- |
| Tenant data     | JWT orgId forged      | Cross-tenant writes        | Missing audit log   | Wrong org query   | Hot partition     | Role escalation                 |
| Auth tokens     | Local JWT secret leak | Token reuse                | No refresh rotation | Tokens in logs    | Login brute force | custom:orgId writable by client |
| Invites         | Forged invite accept  | Role change by contributor | No invite audit     | Invite email dump | Invite spam       | Contributor invites admin       |
| Evidence files  | Stolen presign URL    | Object overwrite           | No upload audit     | Public bucket     | Large uploads     | Path escape                     |
| Stripe webhooks | Unsigned events       | Replay                     | Missing idempotency | Client price IDs  | Flooded webhook   | Free plan upgrade               |
| Public quiz     | Bot signup            | Answer mutation            | Consent missing     | Lead email dump   | Form spam         | N/A                             |

## Phase 1–2 mitigations

- Cognito MFA required (TOTP); local fake MFA gated by `AIDSENTRY_MODE=local`.
- CDK assertion: app client cannot write `custom:orgId`.
- API `requireAuth` + orgId from JWT only; cross-org reads return 404.
- Declarative role permissions: auditor/contributor cannot invite or patch org.
- CloudFront response headers policy (CSP, nosniff, frame-ancestors none).
- CMK + BPA + PITR on data plane; budgets at $20/$50.
- Public quiz: per-IP DynamoDB rate limit (10/min), honeypot, timing check; HMAC unsubscribe tokens; admin leads allowlisted by email.
- Bootstrap race-safe via TransactWrite on `USERID#` membership; email collision returns 409 when userIds differ.

## Still open (later phases)

- Refresh token rotation enforcement tests, Turnstile, WAF flag, full AuditLog on every write, evidence upload pipeline.

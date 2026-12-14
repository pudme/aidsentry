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
- Public quiz: atomic per-IP DynamoDB rate limit (10/min) keyed by `CloudFront-Viewer-Address` or `sourceIp` and never by `X-Forwarded-For`; honeypot; timing check; max 3 report emails per recipient per 24h (silent skip).
- Unsubscribe: HMAC tokens; GET is confirm-only and POST unsubscribes; RFC 8058 one-click headers. The signing secret is an operator-created SecureString, never in CDK or templates.
- Admin leads: allowlisted by **verified** email only. Tokens without an email claim get 401.
- Bootstrap race-safe via TransactWrite on `USERID#` membership; email collision returns 409 when userIds differ.

## Still open (later phases)

- Refresh token rotation enforcement tests, Turnstile, WAF flag, full AuditLog on every write, evidence upload pipeline.
- Direct `execute-api` calls can forge `CloudFront-Viewer-Address`. Add an origin-verify header or a private origin.

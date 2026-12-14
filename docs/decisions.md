# Decisions

## 2026-03-22 — Public quiz lead capture without Turnstile (yet)

**Decision:** Phase 2 public quiz uses per-IP DynamoDB counters (10/min), a honeypot field, and a minimum form-open timing check. Cloudflare Turnstile stays behind a flag (off).

**Why:** No cloud accounts yet; still need spam resistance that works in local CI. Turnstile can flip on after deploy.

## 2026-03-22 — Admin leads via email allowlist

**Decision:** `/api/admin/leads` requires a signed-in user whose email is in `ADMIN_EMAILS` / `config.adminEmails`.

**Why:** Cheapest internal admin gate before a dedicated staff role exists.

**Hardening:** The allowlist only trusts a **verified** email. Pre-token V2 writes `email` onto access tokens only when Cognito has `email_verified=true`; ID tokens carry Cognito's own `email_verified`. `ApiGatewayJwtClaimsVerifier` returns 401 for tokens with no email claim (it no longer invents `${sub}@users.invalid`), and `assertAdminEmail` returns 403 unless `emailVerified === true`.

## 2026-03-22 — Unsubscribe signing secret is operator-created SecureString

**Decision:** No stack creates `/aidsentry/{stage}/unsubscribeSigningSecret`. The operator creates it as an SSM SecureString (`openssl rand -base64 48`). The API Lambda reads it with `WithDecryption: true` at cold start. Its role gets `ssm:GetParameter` on that exact parameter ARN, plus `kms:Decrypt` that only applies under three conditions: `kms:ViaService=ssm.<region>`, `kms:ResourceAliases=alias/aws/ssm`, and the `PARAMETER_ARN` encryption context equal to that parameter. A CDK test fails if any `AWS::SSM::Parameter` in any stack holds a signing secret.

**Why:** CloudFormation cannot create SecureStrings, so a CDK-created parameter would be a plain String whose value sits in the synthesized template.

## 2026-03-22 — Client IP and atomic rate limits

**Decision:**

- `X-Forwarded-For` and `X-Real-IP` are never read.
- **AWS:** the CloudFront `/api/*` behavior uses an allowlist origin request policy that forwards `CloudFront-Viewer-Address`, and the API uses its IP part. If the header is absent, it falls back to `requestContext.http.sourceIp`. `Authorization` reaches the origin through a cache policy with TTL 0/0/1s; every API response sends `Cache-Control: no-store`, so nothing is cached.
- **Local:** the API uses the Node socket's remote address.
- **Counters:** each is a single DynamoDB `UpdateItem ADD count` with the condition `attribute_not_exists(count) OR count < limit`, so concurrent requests cannot overshoot. Counter items carry a `ttl` attribute, and table TTL is enabled. The in-memory DB does the same check-and-set synchronously.
- **Per recipient:** at most 3 report emails per address per fixed 24h window. Above that, the lead is still stored, but no email is sent and the response does not change, so the cap cannot be probed.

**Residual risk:** someone who calls the `execute-api` URL directly, bypassing CloudFront, can set `CloudFront-Viewer-Address` themselves. The fix is a later-phase origin-verify secret header, or WAF on CloudFront plus a private API origin. The per-recipient cap still bounds the mail-bomb risk in that case.

## 2026-03-22 — Unsubscribe is confirm-then-POST (RFC 8058)

**Decision:** `GET /api/public/unsubscribe` and the web `/unsubscribe` page only render a confirm button. `POST /api/public/unsubscribe` performs the unsubscribe. It takes the token from the query (one-click), from a JSON body, or from a form body. Report emails carry `List-Unsubscribe: <…/api/public/unsubscribe?token=…>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`. SES sends those emails through `SendRawEmail`, because `SendEmail` cannot set custom headers.

**Why:** Mail security scanners and link prefetchers follow GET links, and they were silently unsubscribing recipients.

## 2026-03-22 — Cognito FeaturePlan.ESSENTIALS + Pre Token Generation V2_0

**Decision:** User pool uses `FeaturePlan.ESSENTIALS` (not Lite or Plus) and registers pre-token generation via `userPool.addTrigger(UserPoolOperation.PRE_TOKEN_GENERATION_CONFIG, fn, LambdaVersion.V2_0)` returning `claimsAndScopeOverrideDetails` for both access and ID tokens (`orgId` / `role`).

**Why:** Cognito Lite + Pre Token Generation V1 only customizes the ID token. The web app and API JWT authorizer use the **access** token, so Lite left `requireOrg` routes returning 403 in AWS. ESSENTIALS unlocks V2_0 access-token claim overrides. Plus (advanced security) stays deferred for cost; MFA remains required.

**Trade-off:** ESSENTIALS is a paid Cognito tier vs Lite; still cheaper than Plus while unblocking tenant claims on access tokens.

## 2026-03-22 — SSM for appUrl / FROM_EMAIL / SUPPORT_EMAIL (no example.com)

**Decision:** DataStack owns `/aidsentry/{stage}/fromEmail` and `supportEmail` SSM params; WebStack writes `/aidsentry/{stage}/appUrl` (CloudFront URL when no custom domain). API and post-confirmation Lambdas receive parameter **names** and call `loadColdStartConfig` once per cold start. `createAwsDeps` throws if values are missing or `unset`.

**Why:** Avoid shipping `https://example.com` / `noreply@example.com` defaults into AWS runtime or CDK env. Operators set real emails before traffic; app URL comes from the deployed distribution.

## 2026-03-22 — Phase 1 Lambdas use NodejsFunction + local esbuild

**Decision:** API, pre-token, and post-confirmation Lambdas use `aws-lambda-nodejs` NodejsFunction (Node 22, arm64, minify + sourcemap) with `forceDockerBundling: false`. `esbuild` is an infra and root devDependency so CI synths without Docker.

**Why:** PR #2 requires real bundled handlers (`services/api/src/lambda.ts`, `infra/lambdas/pre-token-generation.ts`) instead of `Code.fromInline` stubs.

## 2026-03-22 — Web bucket lives in WebStack

**Decision:** Static web bucket is created in WebStack (not DataStack), still encrypted with the DataStack CMK.

**Why:** Cross-stack OAC from CloudFront to a DataStack bucket created a CDK dependency cycle.

## 2026-03-22 — ESLint strict without type-checked program

**Decision:** Root ESLint uses `typescript-eslint` `strict` (not `strictTypeChecked`).

**Why:** Type-aware lint across the monorepo + CDK deps OOM'd the default Node heap in CI/local. `tsc --noEmit` remains the type gate.

**Trade-off:** Some type-dependent lint rules are unavailable; typecheck script covers correctness.

## 2026-03-22 — Phase 0 local DB fallback

**Decision:** If DynamoDB Local is unreachable, the local API uses `InMemoryDb` instead of failing to start.

**Why:** Docker is optional. Acceptance requires `pnpm dev` on a machine without containers.

**Trade-off:** In-memory data resets on process restart; seed must be re-run.

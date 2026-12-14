# Decisions

## 2026-03-22 — Public quiz lead capture without Turnstile (yet)

**Decision:** Phase 2 public quiz uses per-IP DynamoDB counters (10/min), a honeypot field, and a minimum form-open timing check. Cloudflare Turnstile stays behind a flag (off).

**Why:** No cloud accounts yet; still need spam resistance that works in local CI. Turnstile can flip on after deploy.

## 2026-03-22 — Admin leads via email allowlist

**Decision:** `/api/admin/leads` requires a signed-in user whose email is in `ADMIN_EMAILS` / `config.adminEmails`.

**Why:** Cheapest internal admin gate before a dedicated staff role exists.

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

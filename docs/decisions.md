# Decisions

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

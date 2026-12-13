# Decisions

## 2026-03-22 — Phase 1 Lambda handlers as inline Code for synth

**Decision:** Cognito pre-token and API placeholder Lambdas use `lambda.Code.fromInline` instead of `NodejsFunction` esbuild bundling during synth/CI.

**Why:** Root `pnpm test` invokes CDK assertions without `esbuild` on PATH via `pnpm exec`, which failed asset bundling. Inline code keeps synth offline and credential-free.

**Trade-off:** Real Hono packaging still lands at deploy time via services/api entry.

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

# Decisions

## 2026-03-22 — ESLint strict without type-checked program

**Decision:** Root ESLint uses `typescript-eslint` `strict` (not `strictTypeChecked`).

**Why:** Type-aware lint across the monorepo + CDK deps OOM'd the default Node heap in CI/local. `tsc --noEmit` remains the type gate.

**Trade-off:** Some type-dependent lint rules are unavailable; typecheck script covers correctness.

## 2026-03-22 — Phase 0 local DB fallback

**Decision:** If DynamoDB Local is unreachable, the local API uses `InMemoryDb` instead of failing to start.

**Why:** Docker is optional. Acceptance requires `pnpm dev` on a machine without containers.

**Trade-off:** In-memory data resets on process restart; seed must be re-run.

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "**/src/**/*.test.ts",
      "**/test/**/*.test.ts",
      "**/lambdas/**/*.test.ts",
      "**/apps/web/src/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**", "**/dist/**", "**/cdk.out/**", "**/e2e/**"],
    environment: "node",
  },
});

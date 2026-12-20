import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/types.ts", "src/**/index.ts"],
      thresholds: {
        // SPEC section 13: 100 % branch coverage on the entitlement engine.
        "src/entitlements/decideAccess.ts": {
          branches: 100,
          functions: 100,
          lines: 100,
          statements: 100,
        },
        "src/rights.ts": { branches: 100, functions: 100, lines: 100, statements: 100 },
        "src/pin.ts": { branches: 100, functions: 100, lines: 100, statements: 100 },
      },
    },
  },
});

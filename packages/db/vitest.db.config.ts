import { defineConfig } from "vitest/config";

// DB tests run against the hosted shomer-dev project (no Docker). Files run one at a time
// so the shared dev database stays usable; every test creates unique random users/slugs and cleans up.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});

import { defineConfig } from "vitest/config";

// Unit tests only (no network). Database tests use vitest.db.config.ts (`pnpm db:test`).
export default defineConfig({
  test: { include: ["src/**/*.test.ts"], passWithNoTests: true },
});

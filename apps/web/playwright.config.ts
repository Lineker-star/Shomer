import { defineConfig } from "@playwright/test";

// E2E_PORT lets a run reuse a production server on a port the storage CORS rules allow (3000-3004).
const port = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  outputDir: "./test-results",
  use: {
    baseURL: `http://localhost:${port}`,
    // Locally set PW_CHANNEL=msedge or chrome to reuse an installed browser; CI uses bundled Chromium.
    channel: process.env.PW_CHANNEL || undefined,
    trace: "retain-on-failure",
  },
  webServer: {
    // CI tests the production build: faster per page, and what visitors get.
    command: process.env.CI
      ? `pnpm exec next build && pnpm exec next start -p ${port}`
      : `pnpm exec next dev -p ${port}`,
    url: `http://localhost:${port}/en`,
    reuseExistingServer: !process.env.CI,
    timeout: process.env.CI ? 600_000 : 180_000,
    env: {
      APP_ENV: "development",
      E2E_NO_RATELIMIT: "1",
      // The secret admin door (set in .env.local for real use) would 404 the admin pages under test.
      ADMIN_SECRET_PATH: "",
      ADMIN_EMAIL_2FA: "",
      // Tests must not write to the real R2 buckets: uploads fall back to Supabase Storage.
      R2_ACCOUNT_ID: "",
      NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
      VIDEO_PROVIDER: "mock",
      CRON_SECRET: "e2e-cron-secret-0123456789abcdef",
    },
  },
});

import { defineConfig, devices } from "@playwright/test";
import { E2E_DATABASE_URL, E2E_EMAIL_ENCRYPTION_KEY, E2E_PORT, MAYA_STORAGE_STATE } from "./tests/e2e/env";

const baseURL = `http://localhost:${E2E_PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  outputDir: "test-results/playwright",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  // A production build in its own directory, served against the dedicated E2E database
  // (plus a second copy with an unreachable database for the error state). See tests/e2e/serve.mjs.
  webServer: {
    command: "node tests/e2e/serve.mjs",
    url: `${baseURL}/login`,
    // Reusing one server skips both the fresh build and the error-state server.
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      // The production-mode server refuses to start without it; seed scripts and fixtures use the same key.
      EMAIL_ENCRYPTION_KEY: E2E_EMAIL_ENCRYPTION_KEY,
      E2E_PORT: String(E2E_PORT),
      // Browser tests must never send real invitation emails.
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      // Checkout tests cover the manual-payment path and never reach Midtrans with keys from .env.local.
      // Sandbox checks opt in with E2E_MIDTRANS_SERVER_KEY / E2E_MIDTRANS_CLIENT_KEY.
      MIDTRANS_SERVER_KEY: process.env.E2E_MIDTRANS_SERVER_KEY ?? "",
      MIDTRANS_CLIENT_KEY: process.env.E2E_MIDTRANS_CLIENT_KEY ?? "",
      MIDTRANS_SIGNATURE_KEY: process.env.E2E_MIDTRANS_SIGNATURE_KEY ?? "",
      FOUNDER_EMAILS: "maya@example.com",
      NEXT_PUBLIC_GA_MEASUREMENT_ID: "G-KANBANKITATEST",
    },
  },
  projects: [
    {
      name: "public",
      testMatch: /(?:auth|seo)\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "login",
      testMatch: /login\.setup\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "workspace",
      testMatch: /workspace\/.*\.spec\.ts/,
      dependencies: ["login"],
      use: { ...devices["Desktop Chrome"], storageState: MAYA_STORAGE_STATE },
    },
  ],
});

import { defineConfig } from "@playwright/test";

// E2E runs ONLY against the local Supabase stack (see tests/e2e/README.md).
const GATEWAY = "http://127.0.0.1:54400";
const APP = "http://127.0.0.1:3100";
const chromium = process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: APP,
    trace: "off",
    launchOptions: { executablePath: chromium },
  },
  webServer: [
    {
      command: "node tests/e2e/gateway.mjs",
      url: `${GATEWAY}/auth/v1/health`,
      reuseExistingServer: true,
      env: { GATEWAY_PORT: "54400" },
    },
    {
      command: "npx next start -p 3100 -H 127.0.0.1",
      url: `${APP}/login`,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});

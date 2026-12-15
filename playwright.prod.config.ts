import { defineConfig } from "@playwright/test";

// Runs the E2E story against the DEPLOYED site and the production Supabase project.
// Only for an approved, temporary test run: the accounts it uses are created
// beforehand and everything they create is removed afterwards (see tests/e2e/README.md).
const BASE = process.env.E2E_BASE_URL ?? "";
if (!/^https:\/\//.test(BASE)) throw new Error("E2E_BASE_URL must be the https production URL");
if (process.env.E2E_PROD_CONFIRM !== "yes") throw new Error("Set E2E_PROD_CONFIRM=yes for an approved production test run");
if (!process.env.E2E_PASSWORD) throw new Error("E2E_PASSWORD (random, for the temporary test accounts) is required");

export default defineConfig({
  testDir: "tests/e2e",
  // The production space is real and full (two people), and only one space may exist, so
  // runs against production are limited to checks that never touch a space: sign-in and
  // sign-up pages, validation, and existing-account handling. The full invitation story
  // (sign up → confirm by email → join → refresh) runs against the local stack.
  testMatch: ["signup.spec.ts"],
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: BASE,
    trace: "off",
    launchOptions: { executablePath: process.env.PW_CHROMIUM ?? "/opt/pw-browsers/chromium" },
  },
});

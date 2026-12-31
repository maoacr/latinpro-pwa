import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.PORT ?? 3000);
const baseURL = `http://localhost:${PORT}`;
const TERMS_VERSION_SPEC = /terms-version\.spec\.ts$/;
const DOCUMENTS_SPEC = /documents\.spec\.ts$/;
const NO_SUPABASE = /@no-supabase/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [
        ["github"],
        ["list"],
        ["html", { open: "never" }],
        ["./scripts/no-skipped-tests-reporter.ts"],
      ]
    : "list",
  use: {
    baseURL,
    locale: "es-CO",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: [TERMS_VERSION_SPEC, DOCUMENTS_SPEC],
      grepInvert: NO_SUPABASE,
    },
    {
      // Needs an app built and started without Supabase, so CI runs it in its own job.
      name: "no-supabase",
      use: { ...devices["Desktop Chrome"] },
      grep: NO_SUPABASE,
    },
    {
      // Asking for a document tells every active athlete or coach (ADR-0039), and other specs
      // count the notices of theirs, so it runs once they are done.
      name: "documents",
      use: { ...devices["Desktop Chrome"] },
      testMatch: DOCUMENTS_SPEC,
      dependencies: ["chromium"],
    },
    {
      // Publishing a new terms version sends every onboarded account back to
      // /bienvenida/terminos (S9), so it runs alone once every other spec is done.
      name: "terms-version",
      use: { ...devices["Desktop Chrome"] },
      testMatch: TERMS_VERSION_SPEC,
      dependencies: ["documents"],
    },
  ],
  webServer: {
    // CI builds in its own step, so a build error is not reported as an E2E failure.
    command: `${process.env.CI ? "" : "pnpm build && "}pnpm start --port ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
});

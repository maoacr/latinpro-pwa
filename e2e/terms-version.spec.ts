import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { consentsOf, publishNewTermsVersion } from "./support/onboarding";

/*
 * A new published version of the terms must be accepted again (S9; ADR-0021) against
 * a LOCAL Supabase. Skipped when the local env is not set.
 *
 * Publishing a version is global: every account that accepted the previous one is
 * sent back to /bienvenida/terminos. This spec therefore runs in its own Playwright
 * project ("terms-version") that depends on every other spec, so nothing else runs
 * while it publishes (playwright.config.ts). Accounts created later accept the
 * latest version (see completeOnboarding in support/local-supabase.ts).
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const TERMS = /\/bienvenida\/terminos$/;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];

test.afterAll(async () => {
  if (created.length) await cleanup(serviceClient(), created);
});

async function login(page: Page, account: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

test("a new published version of the terms must be accepted again", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  const client = serviceClient();
  const athlete = await createAccount(client, { username: `e2eonbversion${runSuffix()}`, role: "athlete" });
  created.push(athlete);

  await login(page, athlete);
  await expect(page).toHaveURL(/\/deportista$/);

  const version = await publishNewTermsVersion(client);
  await page.goto("/deportista");
  await expect(page).toHaveURL(TERMS);
  await expect(page.getByRole("heading", { level: 1, name: "Hay cambios en los términos" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-onb-impl-terminos-nueva-version.png`, fullPage: true });
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);

  await page.getByRole("checkbox", { name: `Acepto la versión ${version} de los términos y condiciones` }).check();
  await page.getByRole("checkbox", { name: /política de tratamiento de datos/ }).check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(/\/deportista$/);

  const consents = await consentsOf(client, athlete.id);
  expect(consents.some((c) => c.legal_documents.kind === "terms" && c.legal_documents.version === version)).toBe(true);
});

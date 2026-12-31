import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import {
  type TestAccount,
  answerImageUse,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { imageAnswersOf } from "./support/onboarding";

/*
 * Permission to publish photos and videos (ADR-0040) against a LOCAL Supabase: how she changes it in
 * "Mi cuenta" and what the admin reads before publishing. The first login is in onboarding.spec.ts
 * and the rules of the database in supabase/tests/37_image_use.sql. Set E2E_SCREENSHOT_DIR to save
 * the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const WIDTHS = [390, 834, 1280];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];

async function account(prefix: string, role: TestAccount["role"]) {
  const made = await createAccount(serviceClient(), { username: `${prefix}${runSuffix()}`, role });
  created.push(made);
  return made;
}

test.afterAll(async () => {
  if (created.length) await cleanup(serviceClient(), created);
});

async function login(page: Page, { username, password }: TestAccount, home: RegExp) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-fotos-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  // Nothing wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

test("she gives the permission in 'Mi cuenta', withdraws it, and the history stays", async ({ page }) => {
  const athlete = await account("e2efotos", "athlete");
  const save = () => page.getByRole("button", { name: "Guardar", exact: true }).click();
  await login(page, athlete, /\/deportista$/);
  await page.goto("/deportista/mi-cuenta");
  const row = page.getByRole("region", { name: "Permisos" }).getByRole("link", { name: "Editar Fotos y videos" });
  await expect(row).toContainText("Sin permiso");
  await row.click();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `mi-cuenta-${width}`);
  }
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos míos").click();
  await save();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  await expect(row).toContainText("Con permiso");

  await row.click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await page.getByText("No autorizo", { exact: true }).click();
  await save();
  await expect(row).toContainText("Permiso retirado");
  expect((await imageAnswersOf(serviceClient(), athlete.id)).map((answer) => answer.authorized)).toEqual([false, true, false]);
});

test("the admin finds who cannot be published", async ({ page }) => {
  const client = serviceClient();
  const admin = await account("e2efotosadmin", "admin");
  const yes = await account("e2efotossi", "athlete");
  await answerImageUse(client, yes.id, true);
  const withdrawn = await account("e2efotosno", "athlete");
  await answerImageUse(client, withdrawn.id, true);
  await answerImageUse(client, withdrawn.id, false);

  await login(page, admin, /\/admin$/);
  const list = page.getByRole("region", { name: "Lista de deportistas" });
  const rowOf = ({ id }: TestAccount) => list.locator(`a[href="/admin/deportistas/${id}"]`);
  await page.goto("/admin/deportistas?q=e2efotos&fotos=no");
  await expect(rowOf(withdrawn)).toContainText("Permiso retirado");
  await expect(rowOf(yes)).toHaveCount(0);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `lista-${width}`);
  }
  await page.getByRole("group", { name: "Permiso de fotos y videos" }).getByRole("link", { name: "Con permiso" }).click();
  await expect(rowOf(yes)).toContainText("Con permiso");
  await expect(rowOf(withdrawn)).toHaveCount(0);

  await page.goto(`/admin/deportistas/${withdrawn.id}?tab=terminos`);
  await expect(page.getByRole("list", { name: "Estado y plan" })).toContainText("Fotos: sin permiso");
  const card = page.getByRole("region", { name: "Fotos y videos" });
  await expect(card).toContainText("Retiraron el permiso.");
  await expect(card.getByRole("list", { name: "Respuestas" }).getByRole("listitem")).toHaveCount(3);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `ficha-${width}`);
  }
});

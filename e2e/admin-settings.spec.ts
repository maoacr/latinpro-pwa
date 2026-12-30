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

/*
 * Settings › Bre-B keys (P4c / S4; ADR-0034 L42, L60, docs L61) against a LOCAL Supabase.
 * Skipped when the local env is not set. Set E2E_SCREENSHOT_DIR to save screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const accounts: TestAccount[] = [];
const createdKeys: string[] = [];
let admin: TestAccount;

test.beforeAll(async () => {
  if (skipReason) return;
  admin = await createAccount(serviceClient(), { username: `cfgadm${runSuffix()}`, role: "admin" });
  accounts.push(admin);
});

test.afterAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  if (createdKeys.length) await client.from("breb_keys").delete().in("key", createdKeys);
  if (accounts.length) await cleanup(client, accounts);
});

async function loginAsAdmin(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(admin.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectNoAxeViolations(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-admin-config-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function storedKey(key: string) {
  const { data } = await serviceClient().from("breb_keys").select("label, account_holder").eq("key", key).maybeSingle();
  return data as { label: string | null; account_holder: string | null } | null;
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("adds, edits and deletes a Bre-B key", async ({ page }) => {
      const key = `@cfg${runSuffix()}`;
      createdKeys.push(key);
      await loginAsAdmin(page);
      await page.goto("/admin/configuracion");
      await expect(page.getByRole("heading", { level: 1, name: "Configuración" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Llaves Bre-B de la academia" })).toBeVisible();
      await expectNoAxeViolations(page, `config-${width}`);

      await page.getByRole("button", { name: /^Agregar (otra )?llave$/ }).click();
      await expect(page.getByRole("form", { name: "Nueva llave" })).toBeVisible();
      await expectNoAxeViolations(page, `config-nueva-${width}`);
      await page.getByRole("button", { name: "Guardar llave" }).click();
      await expect(page.getByText("Escribe la llave Bre-B.")).toBeVisible();
      await page.getByLabel(/^Etiqueta/).fill("Secundaria");
      await page.getByLabel(/^Llave Bre-B/).fill(key);
      await page.getByRole("button", { name: "Guardar llave" }).click();
      const list = page.getByRole("list", { name: "Llaves Bre-B" });
      await expect(list).toContainText(key);
      expect(await storedKey(key)).toEqual({ label: "Secundaria", account_holder: null });

      await expect(page.getByRole("button", { name: "Agregar otra llave" })).toBeFocused();
      await page.getByRole("button", { name: `Editar ${key}` }).click();
      await expect(list.getByRole("form", { name: "Editar llave" })).toBeVisible();
      await page.getByLabel(/^Titular/).fill("Club Latin Pro");
      await page.getByRole("button", { name: "Guardar llave" }).click();
      await expect(list).toContainText("Titular: Club Latin Pro");
      expect(await storedKey(key)).toEqual({ label: "Secundaria", account_holder: "Club Latin Pro" });

      await page.getByRole("button", { name: `Eliminar ${key}` }).click();
      const dialog = page.getByRole("alertdialog", { name: "¿Eliminar 1 llave Bre-B?" });
      await expect(dialog).toContainText(key);
      await expect(dialog).toContainText("Debe quedar al menos una llave activa.");
      await expectNoAxeViolations(page, `config-eliminar-${width}`);
      await dialog.getByRole("button", { name: "Eliminar llave" }).click();
      await expect(list).not.toContainText(key);
      expect(await storedKey(key)).toBeNull();
    });
  });
}

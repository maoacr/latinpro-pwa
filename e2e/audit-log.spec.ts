import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { rename } from "./support/attendance";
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
 * "Auditoría" (ADR-0036, L99) against a LOCAL Supabase (skipped when the local env is not set,
 * see support/local-supabase.ts): a change made in the app appears with who did it and the value
 * before and after, the filters, and that only an admin gets in. With axe (WCAG 2.2 AA) on a
 * phone, a tablet and a computer. The log only grows, so every search is by people of this run.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const AUDIT = "/admin/configuracion/auditoria";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia", TestAccount>;
let surname: string;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  surname = `Audita${suffix}`;
  accounts = {
    admin: await createAccount(client, { username: `e2eauditadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eauditcoach${suffix}`, role: "coach" }),
    sofia: await createAccount(client, { username: `e2eauditsofia${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.admin, "Andrea", surname);
  await rename(client, accounts.sofia, "Sofía", surname);
});

test.afterAll(async () => {
  if (accounts) await cleanup(serviceClient(), Object.values(accounts));
});

async function login(page: Page, account: TestAccount, home: RegExp) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

/** Next.js keeps the visited pages hidden: only the field on screen counts. */
const person = (page: Page) => page.getByLabel("Persona", { exact: true }).filter({ visible: true });

async function expectGoodScreen(page: Page) {
  await expect(page).toHaveTitle(/Auditoría/);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
}

test("the admin sees who changed what, before and after, and finds it", async ({ page }) => {
  await login(page, accounts.admin, /\/admin$/);
  await page.goto(`/admin/deportistas/${accounts.sofia.id}`);
  await page.getByLabel(/^Segundo nombre/).fill("Elena");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Datos guardados")).toBeVisible();

  await page.goto("/admin/configuracion");
  await page.getByRole("link", { name: "Ver los cambios" }).click();
  await expect(page).toHaveURL(new RegExp(`${AUDIT}$`));

  await person(page).fill(accounts.sofia.username);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/q=/);
  const row = page.getByRole("list").getByRole("listitem").filter({ hasText: `Andrea ${surname} cambió los datos de la cuenta` });
  await expect(row).toContainText(`Nombre: Sofía ${surname}`);
  await expect(row).toContainText(`Sofía Elena ${surname}`);
  await expectGoodScreen(page);

  await page.getByRole("group", { name: "Sección" }).getByRole("link", { name: "Pagos" }).click();
  await expect(page).toHaveURL(/seccion=pagos/);
  await expect(page.getByRole("heading", { name: "Sin resultados" })).toBeVisible();
  await expect(person(page)).toHaveValue(accounts.sofia.username);
  await expectGoodScreen(page);

  await page.getByRole("link", { name: "Limpiar filtros" }).click();
  await expect(page).toHaveURL(new RegExp(`${AUDIT}$`));
  await expect(person(page)).toHaveValue("");
});

test("nobody else gets in", async ({ page }) => {
  await login(page, accounts.coach, /\/entrenador$/);
  await page.goto(AUDIT);
  await expect(page).not.toHaveURL(new RegExp(AUDIT));
  await expect(page.getByRole("heading", { level: 1, name: "Auditoría" })).toHaveCount(0);
});

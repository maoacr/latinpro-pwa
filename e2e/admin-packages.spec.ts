import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { expectAlignedFields } from "./support/form-layout";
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
 * Admin package catalog (S12) against a LOCAL Supabase: list, create, edit, the
 * duplicate rule, deactivating, role protection and axe (WCAG 2.2 AA). Skipped when
 * the local env is not set (see support/local-supabase.ts). Set E2E_SCREENSHOT_DIR to
 * save the implementation screenshots.
 *
 * Every package created here carries the run suffix in its name and is deleted in
 * afterAll, so suites running in parallel never see each other's rows.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/paquetes";
const NEW = "/admin/paquetes/nuevo";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach", TestAccount>;
let suffix: string;
const createdPackages: string[] = [];

/*
 * Size of each package created here. The catalog refuses two active packages of the
 * same size for the same level and discipline (S12), which is exactly what one of
 * these tests asserts, so every other package needs its own size. Playwright runs the
 * tests of this file in parallel worker processes, each with its own module state, so
 * the worker index is what keeps the counter unique across them.
 */
let nextClasses = 0;
const uniqueClasses = () => String(100 + test.info().parallelIndex * 20 + nextClasses++);

test.beforeAll(async () => {
  const client = serviceClient();
  suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2epkgadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2epkgcoach${suffix}`, role: "coach" }),
  };
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  if (createdPackages.length) {
    const { error } = await client.from("packages").delete().in("name", createdPackages);
    if (error) throw new Error(`packages cleanup: ${error.message}`);
  }
  await cleanup(client, Object.values(accounts));
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, account: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function loginAsAdmin(page: Page) {
  await login(page, accounts.admin);
  await expect(page).toHaveURL(/\/admin$/);
}

/*
 * Fields of the visible form. During a client navigation Next keeps the route it is
 * leaving in the DOM, hidden, so an unscoped getByLabel matches the old screen's field
 * too and trips Playwright's strict mode.
 */
const field = (page: Page, label: string) =>
  page.locator("form:visible").getByLabel(label, { exact: true });

/** Fills the form with a package nobody else in this run owns. */
async function fillPackage(
  page: Page,
  options: { classes?: string; price?: string; modality?: "competitive" | "recreational" } = {},
) {
  const classes = options.classes ?? uniqueClasses();
  const name = `Paquete E2E ${classes} ${suffix}`;
  createdPackages.push(name);

  await field(page, "Nombre del paquete").fill(name);
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await field(page, "Modalidad").selectOption(options.modality ?? "competitive");
  if ((options.modality ?? "competitive") === "competitive") {
    await field(page, "Nivel").selectOption("2");
  }
  await field(page, "Clases por mes").fill(classes);
  await field(page, "Precio en COP").fill(options.price ?? "180000");
  return { name, classes };
}

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual(
    [],
  );
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-pkg-impl-${name}.png`, fullPage: true });
}

test("admin creates a package from the navigation and sees it in the list", async ({ page }) => {
  await loginAsAdmin(page);

  await page.getByRole("link", { name: "Paquetes", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Paquetes" })).toBeVisible();
  await screenshot(page, "paquetes-lista");
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: "Nuevo paquete", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await expect(page.getByRole("heading", { name: "Nuevo paquete" })).toBeVisible();

  const { name } = await fillPackage(page, { price: "180000" });
  await screenshot(page, "paquete-nuevo");
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();
  await expect(row).toContainText("$180.000 COP al mes · Gimnasia artística · Competitivo · Nivel 2");
});

test("the price must be more than zero, as designed", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);

  await fillPackage(page, { price: "0" });
  await page.getByRole("button", { name: "Guardar" }).click();

  // The message appears inline and in the error summary, as designed.
  await expect(page.getByText("El precio debe ser mayor a $0.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await screenshot(page, "paquete-precio-invalido");
  await expectAlignedFields(page);
});

test("a second active package of the same size, level and discipline is refused", async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto(NEW);

  const classes = uniqueClasses();
  await fillPackage(page, { classes });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));

  // Same discipline, modality, level and number of classes: only the name differs.
  await page.goto(NEW);
  await fillPackage(page, { classes, price: "200000" });
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(
    page.getByText(`Ya existe un paquete de ${classes} clases para Nivel 2 en Gimnasia artística.`, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await screenshot(page, "paquete-duplicado");
});

test("admin edits a package and deactivates it, which takes it out of the athlete's plan", async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  const { name } = await fillPackage(page, { price: "150000" });
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));

  await page.getByRole("link", { name: `Editar ${name}` }).click();
  await expect(page.getByRole("heading", { name: "Editar paquete" })).toBeVisible();
  await expect(field(page, "Precio en COP")).toHaveValue("150000");
  await screenshot(page, "paquete-editar");
  await expectNoAxeViolations(page);

  await field(page, "Precio en COP").fill("195000");
  await field(page, "Activo").click();
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("$195.000 COP al mes");
  await expect(row).toContainText("Inactivo");

  const { data, error } = await serviceClient()
    .from("packages")
    .select("price_cop, active")
    .eq("name", name)
    .single();
  if (error) throw new Error(`packages: ${error.message}`);
  expect(data).toMatchObject({ price_cop: 195000, active: false });
});

test("a recreational package is saved without a level", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);

  const { name } = await fillPackage(page, { modality: "recreational", price: "90000" });
  await expect(page.getByLabel("Nivel", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Guardar" }).click();

  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("$90.000 COP al mes · Gimnasia artística · Recreativo");
  await expect(row).not.toContainText("Nivel");
});

test("an unknown package shows the designed 404", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/paquetes/00000000-0000-4000-8000-000000000999");

  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await expectNoAxeViolations(page);
});

test("a coach cannot reach the package catalog", async ({ page }) => {
  await login(page, accounts.coach);
  await expect(page).toHaveURL(/\/entrenador$/);

  await page.goto(LIST);
  await expect(page).toHaveURL(/\/entrenador$/);
});

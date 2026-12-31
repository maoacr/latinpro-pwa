import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { auditActions, cleanupDocuments, findByDocument, letterSuffix, randomDocument } from "./support/athletes";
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
 * Admin coaches against a LOCAL Supabase: list, creation with the credentials card, the
 * coach's first login, the duplicate document, role protection and axe (WCAG 2.2 AA).
 * Skipped when the local env is not set (see support/local-supabase.ts). Set
 * E2E_SCREENSHOT_DIR to save the implementation screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/entrenadores";
const NEW = "/admin/entrenadores/nuevo";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach", TestAccount>;
const documents: Array<{ docType: "CC" | "TI"; docNumber: string }> = [];

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2ecoachadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2ecoachcoach${suffix}`, role: "coach" }),
  };
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  await cleanupDocuments(client, documents);
  await cleanup(client, Object.values(accounts));
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function loginAsAdmin(page: Page) {
  await login(page, accounts.admin.username, accounts.admin.password);
  await expect(page).toHaveURL(/\/admin$/);
}

const field = (page: Page, label: string) =>
  page.locator("form:visible").getByLabel(label, { exact: true });

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-coach-impl-${name}.png`, fullPage: true });
}

test("admin creates a coach from the navigation and the coach logs in", async ({ page, browser }) => {
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Entrenadores", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Entrenadores" })).toBeVisible();
  await screenshot(page, "lista");
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: "Nuevo entrenador" }).click();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await expectNoAxeViolations(page);

  const name = `Prueba${letterSuffix()}`;
  const surname = `Coach${letterSuffix()}`;
  const docNumber = randomDocument();
  documents.push({ docType: "CC", docNumber });
  await field(page, "Primer nombre").fill(name);
  await field(page, "Primer apellido").fill(surname);
  await field(page, "Número de documento").fill(docNumber);
  await screenshot(page, "nuevo");
  await page.getByRole("button", { name: "Crear entrenador" }).click();

  const username = `${name}${surname}`.toLowerCase();
  await expect(page.getByRole("heading", { name: "Entrenador creado" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Credenciales de acceso" })).toContainText(username);
  await expect(page.getByText(docNumber)).toHaveCount(0);
  await screenshot(page, "credencial");
  await expectNoAxeViolations(page);

  const stored = await findByDocument(serviceClient(), "CC", docNumber);
  expect(stored).toMatchObject({ username, role: "coach", is_minor: false });
  expect(await auditActions(serviceClient(), stored?.id ?? "")).toEqual(["coach.created"]);

  await page.getByRole("link", { name: "Volver a entrenadores" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: `${name} ${surname}` })).toContainText(
    "0 grupos · Activo",
  );

  // Next keeps the screen she left alive: opened again, the form is empty, without the card.
  await page.getByRole("link", { name: "Nuevo entrenador" }).click();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await expect(page.getByRole("textbox", { name: "Primer nombre" })).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Entrenador creado" })).toHaveCount(0);

  // First login: the credentials work and the coach goes to her onboarding (ADR-0022).
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const coachPage = await context.newPage();
  await login(coachPage, username, docNumber);
  await expect(coachPage).toHaveURL(/\/bienvenida/);
  await context.close();
});

test("a document that already has an account is refused on its field", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await field(page, "Primer nombre").fill("Prueba");
  await field(page, "Primer apellido").fill("Repetida");
  await field(page, "Número de documento").fill(accounts.coach.password);
  await page.getByRole("button", { name: "Crear entrenador" }).click();

  await expect(field(page, "Número de documento")).toHaveAccessibleDescription(
    "Ya existe una cuenta con este tipo y número de documento.",
  );
  await expectNoAxeViolations(page);
});

test("a coach cannot reach the coach screens", async ({ page }) => {
  await login(page, accounts.coach.username, accounts.coach.password);
  await expect(page).toHaveURL(/\/entrenador$/);
  for (const path of [LIST, NEW]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrenador$/);
  }
});

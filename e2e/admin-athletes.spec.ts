import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import type { DocType } from "../src/lib/accounts/doc-types";

import { expectAlignedFields } from "./support/form-layout";
import {
  auditActions,
  cleanupDocuments,
  findByDocument,
  letterSuffix,
  randomDocument,
} from "./support/athletes";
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
 * Admin creates athletes (S7) against a LOCAL Supabase: list, create form, credentials
 * card, duplicate document, competitive without level, role protection and axe
 * (WCAG 2.2 AA). Skipped when the local env is not set (see support/local-supabase.ts).
 * Set E2E_SCREENSHOT_DIR to save the implementation screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/deportistas";
const NEW = "/admin/deportistas/nueva";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");
test.describe.configure({ mode: "default" });

let accounts: Record<"admin" | "coach" | "athlete", TestAccount>;
const documents: Array<{ docType: DocType; docNumber: string }> = [];
const extraUsernames: string[] = [];

test.beforeAll(async () => {
  const client = serviceClient();
  const own = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eathadmin${own}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eathcoach${own}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2eathatleta${own}`, role: "athlete" }),
  };
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  await cleanupDocuments(client, documents);
  await cleanup(client, Object.values(accounts), extraUsernames);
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

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

/** Fills the required fields with a fresh athlete and remembers it for cleanup. */
async function fillNewAthlete(page: Page, docType: DocType = "TI") {
  const name = `Prueba${letterSuffix()}`;
  const surname = `Atleta${letterSuffix()}`;
  const docNumber = randomDocument();
  documents.push({ docType, docNumber });
  await field(page, "Primer nombre").fill(name);
  await field(page, "Primer apellido").fill(surname);
  await field(page, "Tipo de documento").selectOption(docType);
  await field(page, "Número de documento").fill(docNumber);
  return { name, surname, docType, docNumber };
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
  if (dir) await page.screenshot({ path: `${dir}/latinpro-ath-impl-${name}.png`, fullPage: true });
}

test("admin creates an athlete, sees the credentials once and the athlete logs in", async ({
  page,
  context,
  browser,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await loginAsAdmin(page);
  await page.goto(NEW);

  const athlete = await fillNewAthlete(page, "TI");
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await expect(field(page, "Disciplina").locator("option")).toHaveText([
    "Elige la disciplina",
    "Gimnasia artística",
    "Porras",
  ]);
  await field(page, "Modalidad").selectOption("competitive");
  await field(page, "Nivel").selectOption("2");
  await expect(field(page, "Es adulta")).toHaveAttribute("aria-checked", "false");
  await page.getByRole("button", { name: "Crear deportista" }).click();

  await expect(page.getByRole("heading", { name: "Deportista creada" })).toBeFocused();
  const expected = `${athlete.name}${athlete.surname}`.toLowerCase();
  const card = page.getByRole("region", { name: "Credenciales de acceso" });
  await expect(card).toContainText(expected);
  await expect(card).toContainText("La contraseña es el número de documento.");
  await expect(page.getByText(athlete.docNumber)).toHaveCount(0);
  await expect(page.getByText("@")).toHaveCount(0);

  await page.getByRole("button", { name: "Copiar usuario" }).click();
  await expect(page.getByText("Usuario copiado")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);

  const stored = await findByDocument(serviceClient(), "TI", athlete.docNumber);
  expect(stored).toMatchObject({ username: expected, role: "athlete", is_minor: true });
  expect(stored?.enrollments).toEqual([{ modality: "competitive", level: 2 }]);
  expect(await auditActions(serviceClient(), stored?.id ?? "")).toEqual(["athlete.created"]);

  // Shown once: back to the list, the credentials are gone; the athlete is listed.
  await page.getByRole("link", { name: "Volver a deportistas" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await page.getByRole("searchbox", { name: "Buscar por nombre o usuario" }).fill(expected);
  await page.getByRole("searchbox", { name: "Buscar por nombre o usuario" }).press("Enter");
  const list = page.getByRole("region", { name: "Lista de deportistas" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list).toContainText(`${athlete.name} ${athlete.surname}`);
  await expect(list).toContainText("Nivel 2 · Gimnasia artística");
  await page.getByRole("group", { name: "Nivel" }).getByRole("link", { name: "Nivel 3" }).click();
  await expect(list).toContainText("Ninguna deportista coincide");
  await page.goBack();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Deportista creada" })).toHaveCount(0);

  // Next keeps the screen she left alive: opened again, the form is empty, without the card.
  await page.getByRole("link", { name: "Nueva deportista" }).click();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await expect(page.getByRole("textbox", { name: "Primer nombre" })).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Deportista creada" })).toHaveCount(0);

  // The athlete signs in with username + document number; on her first login she
  // must accept the terms first (S9, ADR-0021).
  const athleteContext = await browser.newContext();
  const athletePage = await athleteContext.newPage();
  await athletePage.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  extraUsernames.push(expected);
  await login(athletePage, expected, athlete.docNumber);
  await expect(athletePage).toHaveURL(/\/bienvenida\/terminos$/);
  await athleteContext.close();
});

test("an athlete is created with her civil registry, which her guardian cannot use (L83)", async ({
  page,
  browser,
}) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await expect(field(page, "Tipo de documento").locator("option")).toHaveText([
    "CC · Cédula de ciudadanía",
    "TI · Tarjeta de identidad",
    "RC · Registro civil",
  ]);
  const athlete = await fillNewAthlete(page, "RC");
  await page.getByRole("button", { name: "Crear deportista" }).click();
  await expect(page.getByRole("heading", { name: "Deportista creada" })).toBeFocused();

  const stored = await findByDocument(serviceClient(), "RC", athlete.docNumber);
  expect(stored).toMatchObject({ role: "athlete", is_minor: true, doc_type: "RC" });
  await page.goto(`${LIST}/${stored?.id}`);
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText(
    `Registro civil · ${athlete.docNumber}`,
  );

  const athleteContext = await browser.newContext();
  const athletePage = await athleteContext.newPage();
  await athletePage.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  const username = stored?.username ?? "";
  extraUsernames.push(username);
  await login(athletePage, username, athlete.docNumber);
  await expect(athletePage).toHaveURL(/\/bienvenida\/terminos$/);
  await expect(field(athletePage, "Tipo de documento").locator("option")).toHaveText([
    "CC · Cédula de ciudadanía",
    "TI · Tarjeta de identidad",
  ]);
  await athleteContext.close();
});

test("a duplicate document type + number shows the error and creates nothing", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await field(page, "Primer nombre").fill(`Prueba${letterSuffix()}`);
  await field(page, "Primer apellido").fill(`Atleta${letterSuffix()}`);
  await field(page, "Tipo de documento").selectOption("CC");
  // createAccount stores the coach's document as CC + its password.
  await field(page, "Número de documento").fill(accounts.coach.password);
  await page.getByRole("button", { name: "Crear deportista" }).click();

  await expect(field(page, "Número de documento")).toHaveAccessibleDescription(
    "Ya existe una deportista con este tipo y número de documento.",
  );
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Revisa los campos marcados:");
  const stored = await findByDocument(serviceClient(), "CC", accounts.coach.password);
  expect(stored?.id).toBe(accounts.coach.id);
});

test("competitive without level shows the validation and creates nothing", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  const athlete = await fillNewAthlete(page);
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await field(page, "Modalidad").selectOption("competitive");
  await page.getByRole("button", { name: "Crear deportista" }).click();

  await expect(field(page, "Nivel")).toHaveAccessibleDescription("Elige el nivel.");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Nivel: Elige el nivel.");
  expect(await findByDocument(serviceClient(), "TI", athlete.docNumber)).toBeNull();
});

for (const role of ["coach", "athlete"] as const) {
  test(`a ${role} cannot reach the athlete admin screens`, async ({ page }) => {
    await login(page, accounts[role].username, accounts[role].password);
    const home = role === "coach" ? /\/entrenador$/ : /\/deportista$/;
    await expect(page).toHaveURL(home);
    for (const path of [LIST, NEW]) {
      await page.goto(path);
      await expect(page).toHaveURL(home);
    }
  });
}

test("unauthenticated /admin/deportistas goes to /login", async ({ page }) => {
  await page.goto(LIST);
  await expect(page).toHaveURL(/\/login$/);
});

test("the Deportistas navigation item is active on the athlete screens", async ({ page }) => {
  await loginAsAdmin(page);
  const nav = page.getByRole("navigation", { name: "Navegación principal" });
  await nav.getByRole("link", { name: "Deportistas" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(nav.getByRole("link", { name: "Deportistas" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("heading", { level: 1, name: "Deportistas" })).toBeVisible();
});

for (const [width, height] of [
  [390, 844],
  [768, 1024],
  [1440, 900],
] as const) {
  test.describe(`athlete screens at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("list, form with errors and credentials card have no WCAG 2.2 AA axe violations", async ({
      page,
    }) => {
      await loginAsAdmin(page);

      await page.goto(LIST);
      await expect(page.getByRole("group", { name: "Estado" })).toBeVisible();
      await screenshot(page, `deportistas-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(NEW);
      await page.getByRole("button", { name: "Crear deportista" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
      await screenshot(page, `deportista-crear-errores-${width}`);
      await expectAlignedFields(page);
      await expectNoAxeViolations(page);

      await fillNewAthlete(page);
      await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
      await field(page, "Modalidad").selectOption("recreational");
      await page.getByRole("button", { name: "Crear deportista" }).click();
      await expect(page.getByRole("heading", { name: "Deportista creada" })).toBeVisible();
      await screenshot(page, `deportista-credencial-${width}`);
      await expectNoAxeViolations(page);
    });
  });
}

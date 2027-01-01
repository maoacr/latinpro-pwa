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
import { fakePush } from "./support/notices";
import { consentsOf, createMinorInUse, personalDataOf } from "./support/onboarding";

/*
 * Another main guardian after the first login (ADR-0021, L102) against a LOCAL Supabase (see
 * e2e/support/local-supabase.ts). Who can, and two at once, is covered by
 * supabase/tests/45_change_main_guardian.sql. Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const CHANGE = /\/bienvenida\/acudiente$/;
const IMAGE = /\/bienvenida\/fotos-y-videos$/;
const HOME = /\/deportista$/;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];
let admin: TestAccount;

test.beforeAll(async () => {
  admin = await createAccount(serviceClient(), { username: `e2echgadmin${runSuffix()}`, role: "admin" });
  created.push(admin);
});

test.afterAll(async () => {
  if (created.length) await cleanup(serviceClient(), created);
});

const person = (firstName: string, firstSurname: string, relationship: string, phone: string) => ({
  full_name: `${firstName} ${firstSurname}`,
  first_name: firstName,
  second_name: null,
  first_surname: firstSurname,
  second_surname: null,
  relationship,
  phone,
});
const MARTA = { ...person("Marta", "Gómez", "Madre", "3105550102"), doc_type: "CC", doc_number: "52123456" };
const JULIO = person("Julio", "Ramírez", "Padre", "3105550103");

/** Marta accepted for her, and Julio is the second guardian. */
async function athleteOf(prefix: string) {
  const account = await createMinorInUse(serviceClient(), {
    username: `${prefix}${runSuffix()}`,
    guardians: [MARTA, JULIO],
  });
  created.push(account);
  return account;
}

const guardiansOf = async (id: string) =>
  (await personalDataOf(serviceClient(), id)).guardians
    .map((g) => [g.is_primary ? "1" : "2", g.full_name, g.relationship, g.phone, g.doc_number].join("|"))
    .sort();

const REGISTERED = ["1|Marta Gómez|Madre|3105550102|52123456", "2|Julio Ramírez|Padre|3105550103|"];

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

const main = (page: Page) => page.getByRole("main");
// Her record stays in the page, hidden, with a form that has the same labels.
const field = (page: Page, label: string) => page.locator("form:visible").getByLabel(label, { exact: true });
const press = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true }).click();
const choose = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByText(name, { exact: true }).click();
const guardiansCard = (page: Page) => page.getByRole("region", { name: "Acudientes" });

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-cambiar-acudiente-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function openRequest(page: Page, athlete: TestAccount) {
  await page.goto(`/admin/deportistas/${athlete.id}`);
  await guardiansCard(page).getByRole("link", { name: /^Cambiar/ }).click();
  await expect(page).toHaveURL(`/admin/deportistas/${athlete.id}/acudiente`);
  await expect(page.getByRole("heading", { name: "Nuevo acudiente principal" })).toBeVisible();
}

/** Julio becomes the main one and Marta stays as the second one. */
async function askForJulio(page: Page, athlete: TestAccount) {
  await openRequest(page, athlete);
  await choose(page, "¿Quién será el acudiente principal?", "Julio Ramírez");
  await choose(page, "¿Quién queda como segundo acudiente?", "Marta Gómez");
  await press(page, "Pedir el cambio");
  await expect(page).toHaveURL(`/admin/deportistas/${athlete.id}`);
  await expect(guardiansCard(page)).toContainText("Cambio pendiente");
}

async function accept(page: Page, docNumber: string) {
  await field(page, "Número de documento").fill(docNumber);
  await page.getByRole("checkbox", { name: "Acepto los términos como acudiente responsable" }).check();
  await page.getByRole("checkbox", { name: "Autorizo el tratamiento de los datos de la deportista" }).check();
  await page.getByRole("checkbox", { name: "Declaro que actúo como representante legal de la deportista" }).check();
  await press(page, "Aceptar y continuar");
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`another person: asked, accepted, and the same on every screen, at ${width} px`, async ({ page, browser }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height });
    const athlete = await athleteOf("e2echgother");
    await login(page, admin);
    await expect(page).toHaveURL(/\/admin$/);
    await openRequest(page, athlete);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await press(page, "Pedir el cambio");
    await expect(main(page).getByRole("alert")).toContainText("Elige quién será el acudiente principal.");

    await choose(page, "¿Quién será el acudiente principal?", "Otra persona");
    await field(page, "Primer nombre").fill("Elena");
    await field(page, "Primer apellido").fill("Peña");
    await field(page, "Parentesco").selectOption("Otro");
    await field(page, "Celular").fill("310 555 0109");
    await choose(page, "¿Quién queda como segundo acudiente?", "Julio Ramírez");
    await expect(main(page)).toContainText("Marta Gómez deja de ser acudiente.");
    await expectAlignedFields(page);
    await check(page, `pedir-${width}`);
    await press(page, "Pedir el cambio");
    await expect(guardiansCard(page)).toContainText("Cambio pendiente");
    await expect(guardiansCard(page)).toContainText("Elena Peña (Otro)");
    await expect(guardiansCard(page).getByRole("link", { name: /^Cambiar/ })).toHaveCount(0);
    expect(await guardiansOf(athlete.id)).toEqual(REGISTERED);
    await check(page, `pendiente-${width}`);

    const context = await browser.newContext({ viewport: { width, height } });
    const hers = await context.newPage();
    await fakePush(hers, { permission: "denied" });
    await login(hers, athlete);
    await expect(hers).toHaveURL(CHANGE);
    await expect(hers.getByRole("checkbox", { checked: true })).toHaveCount(0);
    await check(hers, `aceptar-${width}`);
    await press(hers, "Aceptar y continuar");
    await expect(main(hers).getByRole("alert")).toContainText("Número de documento");
    await check(hers, `aceptar-errores-${width}`);

    // The new guardian is not there: nothing stops her, and it waits in "Inicio" and "Mi cuenta".
    await press(hers, "Hacerlo después");
    await expect(hers).toHaveURL(HOME);
    await expect(hers.getByRole("region", { name: "Cambio de acudiente principal" })).toContainText("Elena Peña");
    await check(hers, `inicio-${width}`);
    await hers.goto("/deportista/mi-cuenta/acudiente");
    await expect(hers.getByText("Hay un cambio de acudiente principal pendiente.")).toBeVisible();
    await expect(hers.getByRole("button", { name: /segundo acudiente/ })).toHaveCount(0);
    await hers.goto("/deportista/mi-cuenta");
    await check(hers, `mi-cuenta-${width}`);
    await hers.getByRole("link", { name: "Abrir Cambio de acudiente principal" }).click();
    await expect(hers).toHaveURL(CHANGE);
    await accept(hers, "41123456");

    // The permission of the photos was Marta's: Elena answers again.
    await expect(hers).toHaveURL(IMAGE);
    expect(await guardiansOf(athlete.id)).toEqual([
      "1|Elena Peña|Otro|3105550109|41123456",
      "2|Julio Ramírez|Padre|3105550103|",
    ]);
    const consents = await consentsOf(serviceClient(), athlete.id);
    expect(consents.map((consent) => consent.guardian_full_name)).toEqual(["Marta Gómez", "Marta Gómez", "Elena Peña", "Elena Peña"]);

    await hers.goto("/bienvenida/acudiente");
    await expect(hers).toHaveURL(IMAGE);
    await press(hers, "Responder después");
    await expect(hers).toHaveURL(HOME);
    await expect(hers.getByRole("region", { name: "Cambio de acudiente principal" })).toHaveCount(0);
    await hers.goto("/deportista/mi-cuenta");
    await expect(hers.getByRole("link", { name: "Editar Acudiente" })).toContainText("Elena Peña · Otro · 310 555 0109");
    await context.close();

    await page.reload();
    await expect(guardiansCard(page)).toContainText("Elena Peña");
    await expect(guardiansCard(page)).not.toContainText("Marta Gómez");
    await expect(guardiansCard(page)).not.toContainText("Cambio pendiente");
  });
}

test("the second guardian becomes the main one, and both change places", async ({ page, browser }) => {
  const athlete = await athleteOf("e2echgswap");
  await login(page, admin);
  await expect(page).toHaveURL(/\/admin$/);
  await askForJulio(page, athlete);

  const context = await browser.newContext();
  const hers = await context.newPage();
  await login(hers, athlete);
  await expect(hers).toHaveURL(CHANGE);
  // The academy has the name already, so only the document is asked.
  await expect(field(hers, "Primer nombre")).toHaveCount(0);
  await accept(hers, "80123456");
  await expect(hers).toHaveURL(IMAGE);
  await context.close();
  expect(await guardiansOf(athlete.id)).toEqual([
    "1|Julio Ramírez|Padre|3105550103|80123456",
    "2|Marta Gómez|Madre|3105550102|52123456",
  ]);

  // It was faster than the admin, who still has the question open.
  await press(page, "Cancelar cambio");
  await page.getByRole("button", { name: "Sí, cancelar cambio" }).click();
  await expect(page.getByText("El nuevo acudiente ya aceptó")).toBeVisible();
  await expect(guardiansCard(page)).not.toContainText("Cambio pendiente");
});

test("taken back while the new guardian has it open: nothing is accepted and nobody changes", async ({ page, browser }) => {
  const athlete = await athleteOf("e2echgback");
  await login(page, admin);
  await expect(page).toHaveURL(/\/admin$/);
  await askForJulio(page, athlete);

  const context = await browser.newContext();
  const hers = await context.newPage();
  await login(hers, athlete);
  await expect(hers).toHaveURL(CHANGE);

  await press(page, "Cancelar cambio");
  await expect(page.getByRole("alertdialog")).toContainText("Marta Gómez sigue como acudiente principal");
  await check(page, "cancelar");
  await page.getByRole("button", { name: "Sí, cancelar cambio" }).click();
  await expect(guardiansCard(page)).not.toContainText("Cambio pendiente");

  await accept(hers, "80123456");
  await expect(main(hers).getByRole("alert")).toContainText("La academia canceló este cambio.");
  await check(hers, "cancelado");
  await press(hers, "Continuar");
  await expect(hers).toHaveURL(HOME);
  await context.close();
  expect(await guardiansOf(athlete.id)).toEqual(REGISTERED);
  expect(await consentsOf(serviceClient(), athlete.id)).toHaveLength(2);
});

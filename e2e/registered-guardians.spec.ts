import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { expectAlignedFields } from "./support/form-layout";
import {
  type TestAccount,
  cleanup,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { fakePush } from "./support/notices";
import { consentsOf, createFirstLoginAccount, personalDataOf } from "./support/onboarding";

/*
 * The first login with the guardians that the academy registered, and going back in it (L101;
 * ADR-0021, ADR-0022), against a LOCAL Supabase (see e2e/support/local-supabase.ts).
 * Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const TERMS = /\/bienvenida\/terminos$/;
const IMAGE = /\/bienvenida\/fotos-y-videos$/;
const DATA = /\/bienvenida\/datos$/;
const NOTICES = /\/bienvenida\/avisos$/;
const HOME = /\/deportista$/;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];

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
const MARTA = person("Marta", "Gómez", "Madre", "3105550102");
const JULIO = person("Julio", "Ramírez", "Padre", "3105550103");

/** An athlete as the admin leaves her in "Nueva deportista", with "Datos adicionales". */
async function registered(prefix: string, guardians: Array<typeof MARTA>, minor = true) {
  const client = serviceClient();
  const account = await createFirstLoginAccount(client, { username: `${prefix}${runSuffix()}`, role: "athlete", minor });
  created.push(account);
  const personal = await client.from("personal_data").insert({
    profile_id: account.id,
    preloaded_at: new Date().toISOString(),
    birth_date: minor ? "2014-03-14" : "2000-05-05",
    address: "Calle 7 # 12 - 34",
    address_road_type: "calle",
    address_road_number: "7",
    address_cross_number: "12",
    address_plate: "34",
    address_place_type: "house",
    neighborhood: "Balmoral",
    city: "Fusagasugá",
    emergency_name: "Rosa Díaz",
    emergency_first_name: "Rosa",
    emergency_first_surname: "Díaz",
    emergency_phone: "3105550104",
  });
  if (personal.error) throw new Error(`personal_data: ${personal.error.message}`);
  for (const [index, guardian] of guardians.entries()) {
    const { error } = await client
      .from("guardians")
      .insert({ ...guardian, athlete_id: account.id, is_primary: index === 0 });
    if (error) throw new Error(`guardians: ${error.message}`);
  }
  return account;
}

const guardiansOf = async (id: string) =>
  (await personalDataOf(serviceClient(), id)).guardians
    .map((g) => [g.is_primary ? "1" : "2", g.full_name, g.relationship, g.phone, g.doc_number].join("|"))
    .sort();

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const press = (page: Page, name: string) => page.getByRole("main").getByRole("button", { name, exact: true }).click();
const choose = (page: Page, group: string, name: string) =>
  page.getByRole("radiogroup", { name: group }).getByText(name, { exact: true }).click();
const whoAccepts = (page: Page, name: string) => choose(page, "¿Quién acepta los términos?", name);

async function accept(page: Page) {
  await page.getByRole("checkbox", { name: "Acepto los términos como acudiente responsable" }).check();
  await page.getByRole("checkbox", { name: "Autorizo el tratamiento de los datos de la deportista" }).check();
  await page.getByRole("checkbox", { name: "Declaro que actúo como representante legal de la deportista" }).check();
  await press(page, "Aceptar y continuar");
}

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-acudientes-impl-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** From the photos to the step of the guardian. */
async function toGuardianStep(page: Page) {
  await expect(page).toHaveURL(IMAGE);
  await press(page, "Responder después");
  await expect(page.getByText("Paso 1 de 6 · Identidad")).toBeVisible();
  await press(page, "Continuar");
  await expect(page.getByText("Paso 2 de 6 · Contacto")).toBeVisible();
  await press(page, "Continuar");
  await expect(page.getByText("Paso 3 de 6 · Acudiente")).toBeVisible();
}

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`the registered main guardian accepts and only writes her document, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const athlete = await registered("e2eregmain", [MARTA, JULIO]);
    await login(page, athlete);
    await expect(page).toHaveURL(TERMS);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(field(page, "Primer nombre")).toHaveCount(0);
    await check(page, `quien-${width}`);

    await press(page, "Aceptar y continuar");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Elige quién acepta los términos.");
    await check(page, `quien-errores-${width}`);

    await whoAccepts(page, "Marta Gómez");
    await expect(field(page, "Primer nombre")).toHaveCount(0);
    await field(page, "Número de documento").fill("52123456");
    await expectAlignedFields(page);
    await check(page, `marta-${width}`);
    await accept(page);

    await toGuardianStep(page);
    await expect(field(page, "Nombre")).toHaveValue("Marta Gómez");
    await expect(field(page, "Nombre")).not.toBeEditable();
    const second = page.getByRole("group", { name: "Segundo acudiente" });
    await expect(second.getByLabel("Primer nombre", { exact: true })).toHaveValue("Julio");
    await expect(second.getByLabel("Celular", { exact: true })).toHaveValue("3105550103");
    await expectAlignedFields(page);
    await check(page, `paso-acudiente-${width}`);
    await press(page, "Siguiente");
    await expect(page.getByText("Paso 4 de 6 · Emergencia")).toBeVisible();
    expect(await guardiansOf(athlete.id)).toEqual([
      "1|Marta Gómez|Madre|3105550102|52123456",
      "2|Julio Ramírez|Padre|3105550103|",
    ]);
  });
}

test("the registered second guardian accepts: they change places and nobody is lost", async ({ page }) => {
  const athlete = await registered("e2eregsecond", [MARTA, JULIO]);
  await login(page, athlete);
  // What is ticked by one person does not count for another.
  await whoAccepts(page, "Marta Gómez");
  await page.getByRole("checkbox", { name: "Acepto los términos como acudiente responsable" }).check();
  await whoAccepts(page, "Julio Ramírez");
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await field(page, "Número de documento").fill("80123456");
  await accept(page);
  await expect(page).toHaveURL(IMAGE);
  expect(await guardiansOf(athlete.id)).toEqual([
    "1|Julio Ramírez|Padre|3105550103|80123456",
    "2|Marta Gómez|Madre|3105550102|",
  ]);
  const consents = await consentsOf(serviceClient(), athlete.id);
  expect(consents.map((consent) => consent.guardian_full_name)).toEqual(["Julio Ramírez", "Julio Ramírez"]);
});

test("another person accepts: she says who stays, and only her phone is missing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const athlete = await registered("e2eregother", [MARTA, JULIO]);
  await login(page, athlete);
  await whoAccepts(page, "Otra persona");
  await field(page, "Primer nombre").fill("Elena");
  await field(page, "Primer apellido").fill("Peña");
  await field(page, "Número de documento").fill("41123456");
  await field(page, "Parentesco").selectOption("Otro");
  await accept(page);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Elige quién queda como segundo acudiente.");
  await expectAlignedFields(page);
  await check(page, "otra-persona-390");
  await choose(page, "¿Quién queda como segundo acudiente?", "Marta Gómez");
  await press(page, "Aceptar y continuar");

  await toGuardianStep(page);
  await expect(field(page, "Nombre")).toHaveValue("Elena Peña");
  await page.getByLabel("Celular", { exact: true }).first().fill("310 555 0109");
  await press(page, "Siguiente");
  await expect(page.getByText("Paso 4 de 6 · Emergencia")).toBeVisible();
  expect(await guardiansOf(athlete.id)).toEqual([
    "1|Elena Peña|Otro|3105550109|41123456",
    "2|Marta Gómez|Madre|3105550102|",
  ]);
});

test("a registered name that is written in another way is corrected, and is the same person", async ({ page }) => {
  const athlete = await registered("e2eregspell", [person("Martha", "Gomes", "Madre", "3105550102")]);
  await login(page, athlete);
  await whoAccepts(page, "Martha Gomes");
  await press(page, "Corregir nombre o parentesco");
  await field(page, "Primer nombre").fill("Marta");
  await field(page, "Primer apellido").fill("Gómez");
  await field(page, "Número de documento").fill("52123456");
  await accept(page);
  await expect(page).toHaveURL(IMAGE);
  expect(await guardiansOf(athlete.id)).toEqual(["1|Marta Gómez|Madre|3105550102|52123456"]);
});

test("the academy corrects a guardian while the sheet is open: nothing is accepted until it is read again", async ({ page }) => {
  const athlete = await registered("e2eregstale", [MARTA, JULIO]);
  await login(page, athlete);
  await whoAccepts(page, "Marta Gómez");
  await field(page, "Número de documento").fill("52123456");
  const changed = await serviceClient()
    .from("guardians")
    .update({ full_name: "Julián Ramírez", first_name: "Julián" })
    .eq("athlete_id", athlete.id)
    .eq("is_primary", false);
  expect(changed.error).toBeNull();
  await accept(page);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("La academia cambió algo");
  expect(await consentsOf(serviceClient(), athlete.id)).toEqual([]);
  await press(page, "Ver los datos actuales");
  await expect(page.getByRole("radiogroup").getByText("Julián Ramírez")).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

/** An adult, to reach every step without a guardian. */
async function adultAt(page: Page, prefix: string) {
  const athlete = await registered(prefix, [], false);
  await login(page, athlete);
  await expect(page).toHaveURL(TERMS);
  await expect(page.getByText(/acudiente/i)).toHaveCount(0);
  return athlete;
}

async function acceptAsAdult(page: Page) {
  await page.getByRole("checkbox", { name: "Acepto los términos y condiciones" }).check();
  await page.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" }).check();
  await press(page, "Aceptar y continuar");
}

/** Wherever the form opens again, its buttons lead to the last step. */
async function toSummary(page: Page) {
  const main = page.getByRole("main");
  const label = main.getByText(/^Paso \d de \d/);
  await expect(label).toBeVisible();
  for (let current = await label.innerText(); !current.includes("Resumen"); current = await label.innerText()) {
    await main.getByRole("button", { name: /^(Continuar|Siguiente)$/ }).click();
    await expect(label).not.toHaveText(current);
  }
}

const noFailure = (page: Page) => expect(page.getByRole("main").getByText(/^No pudimos/)).toHaveCount(0);

/** Leaves the step she is in twice in the history, so going back finds it after it is finished. */
async function openTwice(page: Page) {
  await page.goto("/login");
  await page.goto("/deportista");
}

/** The back button. Before the first page it leaves the app, and she opens it again. */
async function back(page: Page) {
  await page.goBack();
  if (page.url() === "about:blank") await page.goto("/login");
}

test("an adult: going back from each step never leaves her stuck", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await fakePush(page, { permission: "default" });
  await adultAt(page, "e2eregback");

  await back(page);
  await expect(page).toHaveURL(TERMS);
  await openTwice(page);
  await acceptAsAdult(page);
  await expect(page).toHaveURL(IMAGE);

  await back(page);
  await expect(page).toHaveURL(IMAGE);
  await openTwice(page);
  await press(page, "Responder después");
  await expect(page).toHaveURL(DATA);
  await expect(page.getByRole("main").getByText("Paso 1 de 5 · Identidad")).toBeVisible();

  await back(page);
  await expect(page).toHaveURL(DATA);
  await toSummary(page);
  await back(page);
  await expect(page).toHaveURL(DATA);
  await noFailure(page);
  await openTwice(page);
  await toSummary(page);
  await press(page, "Confirmar datos");
  await expect(page).toHaveURL(NOTICES);
  await expect(page.getByRole("heading", { name: "Recibe los avisos" })).toBeVisible();

  // What the owner ran into: back from the last screen showed a finished form that could not be sent.
  await back(page);
  await expect(page).toHaveURL(/\/(bienvenida\/avisos|deportista)$/);
  await expect(page.getByRole("main").getByText(/^Paso \d/)).toHaveCount(0);
  await noFailure(page);
  await page.goto("/deportista");
  await expect(page).toHaveURL(HOME);
});

test("a form left open in another tab writes nothing and goes on", async ({ page, context }) => {
  test.setTimeout(120_000);
  await fakePush(page, { permission: "denied" });
  const athlete = await registered("e2eregtabs", [MARTA, JULIO]);
  await login(page, athlete);
  await whoAccepts(page, "Marta Gómez");
  await field(page, "Número de documento").fill("52123456");
  await accept(page);
  await toGuardianStep(page);

  const old = await context.newPage();
  await old.goto("/bienvenida/datos");
  await expect(old.getByText("Paso 6 de 6 · Resumen")).toBeVisible();
  await press(old, "Editar Acudiente");
  await expect(old.getByText("Paso 3 de 6 · Acudiente")).toBeVisible();

  // Halfway: the older copy cannot delete what was saved since.
  await page.getByRole("group", { name: "Segundo acudiente" }).getByLabel("Celular", { exact: true }).fill("320 111 2233");
  await press(page, "Siguiente");
  await expect(page.getByText("Paso 4 de 6 · Emergencia")).toBeVisible();
  await press(old, "Quitar segundo acudiente");
  await press(old, "Siguiente");
  await expect(old.getByRole("main").getByRole("alert")).toContainText("ya se guardaron desde otra pantalla");
  const saved = ["1|Marta Gómez|Madre|3105550102|52123456", "2|Julio Ramírez|Padre|3201112233|"];
  expect(await guardiansOf(athlete.id)).toEqual(saved);

  // When everything is done, it goes on to where she is.
  await toSummary(page);
  await press(page, "Confirmar datos");
  await expect(page).toHaveURL(/\/(bienvenida\/avisos|deportista)$/);
  await press(old, "Siguiente");
  await expect(old).toHaveURL(/\/(bienvenida\/avisos|deportista)$/);
  expect(await guardiansOf(athlete.id)).toEqual(saved);
});

test("without a session in the middle of a step she is asked to sign in again", async ({ page, context }) => {
  await adultAt(page, "e2eregsession");
  await context.clearCookies();
  await acceptAsAdult(page);
  await expect(page).toHaveURL(/\/sesion-expirada$/);
});

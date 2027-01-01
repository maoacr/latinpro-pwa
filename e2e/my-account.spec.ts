import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { auditActions } from "./support/athletes";
import { expectAlignedFields } from "./support/form-layout";
import {
  type TestAccount,
  cleanup,
  answerImageUse,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { personalDataOf } from "./support/onboarding";

/*
 * "Mi cuenta" of the three roles (ADR-0035) against a LOCAL Supabase: each person changes her own
 * data and sees it saved. What the database refuses is covered by supabase/tests/33_my_account.sql,
 * and the photo by profile-photos.spec.ts. Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const ATHLETE = "/deportista/mi-cuenta";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "athlete", TestAccount>;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eaccadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eacccoach${suffix}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2eaccathlete${suffix}`, role: "athlete" }),
  };
  // The account of a minor: the academy marked her, and her guardian accepted the terms.
  const minor = await client.from("profiles").update({ is_minor: true }).eq("id", accounts.athlete.id);
  const born = await client
    .from("personal_data")
    .update({ birth_date: "2014-03-14" })
    .eq("profile_id", accounts.athlete.id);
  const guardian = await client.from("guardians").insert({
    athlete_id: accounts.athlete.id,
    full_name: "Marta Gómez Ruiz",
    relationship: "Madre",
    phone: "3100000001",
    is_primary: true,
  });
  const failed = minor.error ?? born.error ?? guardian.error;
  if (failed) throw new Error(failed.message);
  // The text for a minor is another one: without an answer the login would stop to ask for it.
  await answerImageUse(client, accounts.athlete.id, false);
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

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-mi-cuenta-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after a save: wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const field = (page: Page, label: string) => page.locator("form:visible").getByLabel(label, { exact: true });
const row = (page: Page, title: string) =>
  page.locator('section[aria-label="Tus datos"]:visible').getByRole("link", { name: `Editar ${title}`, exact: true });

async function open(page: Page, title: string, path: string) {
  await row(page, title).click();
  await expect(page).toHaveURL(path);
}

async function save(page: Page, back: string) {
  await page.locator("form:visible").getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(back);
  await expect(page.getByText("Datos actualizados").first()).toBeVisible();
}

/** Free space between the end of one element and the start of the next one below it. */
async function gapBelow(above: Locator, below: Locator) {
  const [first, second] = await Promise.all([above.boundingBox(), below.boundingBox()]);
  if (!first || !second) throw new Error("Both elements must be visible");
  return second.y - (first.y + first.height);
}

for (const width of [390, 834, 1440]) {
  test(`the athlete: her account and its forms at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, accounts.athlete, /\/deportista$/);
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("link", { name: "Mi cuenta" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta" })).toBeVisible();
    await expect(row(page, "Acudiente")).toBeVisible();
    await check(page, `deportista-${width}`);
    for (const section of ["identidad", "contacto", "acudiente", "emergencia", "salud"]) {
      await page.goto(`${ATHLETE}/${section}`);
      await expect(page.locator("form:visible")).toBeVisible();
      await expectAlignedFields(page);
      await check(page, `deportista-${section}-${width}`);
    }

    // The longest form, with the second guardian open: nothing touches the notice or the bottom bar.
    await page.goto(`${ATHLETE}/acudiente`);
    const form = page.locator("form:visible");
    await form.getByRole("button", { name: "Agregar segundo acudiente" }).click();
    const notice = form.getByText("El acudiente que aceptó los términos no se cambia desde aquí.");
    expect(await gapBelow(form.getByRole("button", { name: "Quitar segundo acudiente" }), notice)).toBeGreaterThanOrEqual(16);
    if (width < 768) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const bar = page.getByRole("navigation", { name: "Navegación principal" });
      expect(await gapBelow(form.getByRole("link", { name: "Cancelar" }), bar)).toBeGreaterThanOrEqual(16);
    }
  });
}

test("the athlete changes her data, and opens each form again with what is saved", async ({ page }) => {
  const client = serviceClient();
  const { athlete } = accounts;
  await login(page, athlete, /\/deportista$/);
  await page.goto(ATHLETE);

  await open(page, "Salud (opcional)", `${ATHLETE}/salud`);
  await field(page, "Alergias").fill("Penicilina");
  await field(page, "Tipo de sangre").selectOption("O+");
  await save(page, ATHLETE);
  await expect(row(page, "Salud (opcional)")).toContainText("Alergias: Penicilina");

  // Leaving with changes asks first, and what was left is not there the next time.
  await open(page, "Salud (opcional)", `${ATHLETE}/salud`);
  await expect(field(page, "Alergias")).toHaveValue("Penicilina");
  await field(page, "Alergias").fill("Se queda sin guardar");
  await page.locator("form:visible").getByRole("link", { name: "Cancelar" }).click();
  await page.getByRole("alertdialog", { name: "¿Salir sin guardar?" }).getByRole("button", { name: "Salir sin guardar" }).click();
  await expect(page).toHaveURL(ATHLETE);
  await open(page, "Salud (opcional)", `${ATHLETE}/salud`);
  await expect(field(page, "Alergias")).toHaveValue("Penicilina");
  await page.locator("form:visible").getByRole("link", { name: "Cancelar" }).click();

  await open(page, "Acudiente", `${ATHLETE}/acudiente`);
  await expect(field(page, "Nombre")).toHaveValue("Marta Gómez Ruiz");
  await expect(field(page, "Nombre")).toHaveAttribute("readonly");
  await field(page, "Celular").fill("311 111 1111");
  await save(page, ATHLETE);
  await expect(row(page, "Acudiente")).toContainText("Marta Gómez Ruiz · Madre · 311 111 1111");

  await open(page, "Identidad", `${ATHLETE}/identidad`);
  await field(page, "Segundo apellido").fill("Gómez");
  await field(page, "Fecha de nacimiento").fill("1999-05-01");
  await expect(page.getByText("no coincide con tu registro como menor de edad")).toBeVisible();
  await save(page, ATHLETE);
  await expect(row(page, "Identidad")).toContainText("La academia revisará este cambio.");

  const saved = await personalDataOf(client, athlete.id);
  expect(saved.personal).toMatchObject({ birth_date: "1999-05-01" });
  expect(saved.health).toMatchObject({ allergies: "Penicilina", blood_type: "O+" });
  expect(saved.guardians).toMatchObject([{ full_name: "Marta Gómez Ruiz", phone: "3111111111" }]);
  expect(await auditActions(client, athlete.id)).toEqual(
    expect.arrayContaining(["guardian.updated", "health_data.updated", "personal_data.updated", "profile.names_updated"]),
  );

  // Not a section of hers.
  await page.goto(`${ATHLETE}/pagos`);
  await expect(page).toHaveURL(ATHLETE);
});

test("health: what she wrote before stays until she says what it is, and a new injury is added later (L104)", async ({ page }) => {
  const client = serviceClient();
  const { athlete } = accounts;
  const before = "Asma y esguince de rodilla";
  const old = await client.from("health_data").upsert({ profile_id: athlete.id, conditions: before });
  if (old.error) throw new Error(old.error.message);
  const health = async () => (await personalDataOf(client, athlete.id)).health;
  const open = () => page.goto(`${ATHLETE}/salud`);

  await login(page, athlete, /\/deportista$/);
  await page.goto(ATHLETE);
  await expect(row(page, "Salud (opcional)")).toContainText(`Condiciones o lesiones: ${before}`);
  for (const width of [390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open();
    await expect(page.getByRole("region", { name: "Lo que escribiste antes" })).toContainText(before);
    await expectAlignedFields(page);
    await check(page, `deportista-salud-antes-${width}`);
  }
  await field(page, "EPS").fill("EPS de ejemplo");
  await save(page, ATHLETE);
  expect(await health()).toMatchObject({ conditions: before, injuries: null, medical_conditions: null });

  await open();
  await page.getByRole("button", { name: "Es una condición médica" }).click();
  await expect(field(page, "¿Cuál o cuáles?")).toBeFocused();
  await field(page, "¿Cuál o cuáles?").fill("Asma");
  await page.getByRole("switch", { name: "¿Tienes o tuviste alguna lesión?" }).click();
  await field(page, "Nombre de la lesión").fill("Esguince de rodilla");
  await field(page, "Mes").selectOption("Marzo");
  await field(page, "Año").selectOption("2024");
  await field(page, "Día").selectOption("12");
  await save(page, ATHLETE);
  await expect(row(page, "Salud (opcional)")).toContainText("Lesiones: Esguince de rodilla (12 de marzo de 2024)");

  await open();
  await page.getByRole("button", { name: "Agregar otra lesión" }).click();
  const second = page.getByRole("group", { name: "Lesión 2" });
  await second.getByLabel("Nombre de la lesión").fill("Golpe en el codo");
  await second.getByLabel("Mes", { exact: true }).selectOption("Octubre");
  await second.getByLabel("Año", { exact: true }).selectOption("2025");
  await expectAlignedFields(page);
  await check(page, "deportista-salud-lesiones");
  await save(page, ATHLETE);
  expect(await health()).toMatchObject({
    conditions: null,
    medical_conditions: "Asma",
    injuries: [
      { name: "Golpe en el codo", date: "2025-10" },
      { name: "Esguince de rodilla", date: "2024-03-12" },
    ],
  });
});

test("the coach changes her phone, not her registered name", async ({ page }) => {
  await login(page, accounts.coach, /\/entrenador$/);
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page.getByRole("button", { name: "Agregar foto" })).toBeVisible();
  // The same way in to her documents as an athlete.
  const documents = page.getByRole("main").getByRole("link", { name: /^Mis documentos/ });
  await expect(documents).toHaveAttribute("href", "/entrenador/documentos");
  await check(page, "entrenador");
  await open(page, "Celular", "/entrenador/mi-cuenta/datos");
  await expect(field(page, "Primer nombre")).toHaveAttribute("readonly");
  await expectAlignedFields(page);
  await check(page, "entrenador-datos");
  await field(page, "Celular").fill("300 123 4567");
  await save(page, "/entrenador/mi-cuenta");
  await expect(row(page, "Celular")).toContainText("300 123 4567");
});

test("the admin gets to her account from 'Más' and corrects her name", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, accounts.admin, /\/admin$/);
  await page.goto("/admin/mas");
  await page.getByRole("main").getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page).toHaveURL("/admin/mi-cuenta");
  await expect(page.getByRole("link", { name: "Más" })).toHaveAttribute("aria-current", "page");
  await check(page, "admin");
  await open(page, "Nombre", "/admin/mi-cuenta/datos");
  await field(page, "Primer nombre").fill("Adela");
  await save(page, "/admin/mi-cuenta");
  await expect(page.getByRole("heading", { level: 2, name: /^Adela/ })).toBeVisible();
  // The menu of every screen has the new name.
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await expect(page.getByRole("dialog").getByText(/^Adela/)).toBeVisible();
});

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { auditActions, cleanupDocuments, findByDocument, letterSuffix, randomDocument } from "./support/athletes";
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
import { consentsOf, personalDataOf } from "./support/onboarding";

/*
 * The record of an athlete (ADR-0022, ADR-0036) against a LOCAL Supabase: what the admin writes when
 * registering her, how she reviews it on her first login, and what the admin reads later. The rules
 * of the database are covered by supabase/tests/35_athlete_record.sql. Set E2E_SCREENSHOT_DIR to
 * save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const NEW = "/admin/deportistas/nueva";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const document = randomDocument();
let admin: TestAccount;

test.beforeAll(async () => {
  admin = await createAccount(serviceClient(), { username: `e2erecadmin${runSuffix()}`, role: "admin" });
});

test.afterAll(async () => {
  const client = serviceClient();
  await cleanupDocuments(client, [{ docType: "TI", docNumber: document }]);
  if (admin) await cleanup(client, [admin]);
});

async function login(page: Page, username: string, password: string, home: RegExp) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-ficha-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const field = (page: Page, label: string) => page.getByRole("main").getByLabel(label, { exact: true });
const press = (page: Page, name: string) => page.getByRole("main").getByRole("button", { name, exact: true }).click();

for (const width of [390, 768, 1440]) {
  test(`"Datos adicionales" keeps its fields level at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, admin.username, admin.password, /\/admin$/);
    await page.goto(NEW);
    await press(page, "Datos adicionales");
    for (const group of ["Agregar dirección", "Agregar acudiente", "Agregar contacto de emergencia"]) await press(page, group);
    await field(page, "Tipo de vía").selectOption("calle");
    await expectAlignedFields(page);
    await check(page, `registro-${width}`);
    await press(page, "Crear deportista");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Contacto de emergencia, Celular:");
    await expectAlignedFields(page);
    await check(page, `registro-errores-${width}`);
  });
}

test("the academy registers what it knows, she reviews it, and the admin reads the whole record", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const client = serviceClient();
  const surname = `Ficha${letterSuffix()}`;

  // At registration.
  await login(page, admin.username, admin.password, /\/admin$/);
  await page.goto(NEW);
  await field(page, "Primer nombre").fill("Sofía");
  await field(page, "Primer apellido").fill(surname);
  await field(page, "Número de documento").fill(document);
  await press(page, "Datos adicionales");
  await field(page, "Fecha de nacimiento").fill("2014-03-14");
  await press(page, "Agregar acudiente");
  const guardian = page.getByRole("group", { name: "Acudiente", exact: true });
  await guardian.getByLabel("Primer nombre", { exact: true }).fill("Marta");
  await guardian.getByLabel("Primer apellido", { exact: true }).fill("Ruiz");
  await guardian.getByLabel("Parentesco", { exact: true }).selectOption("Madre");
  await guardian.getByLabel("Celular", { exact: true }).fill("310 555 0102");
  await press(page, "Crear deportista");
  await expect(page.getByRole("heading", { name: "Deportista creada" })).toBeVisible();

  const athlete = (await findByDocument(client, "TI", document))!;
  expect(await personalDataOf(client, athlete.id)).toMatchObject({
    personal: { birth_date: "2014-03-14", completed_at: null },
    health: null,
    guardians: [{ full_name: "Marta Ruiz", phone: "3105550102", is_primary: true }],
  });
  expect(await consentsOf(client, athlete.id)).toEqual([]);
  expect(await auditActions(client, athlete.id)).toEqual(expect.arrayContaining(["personal_data.updated", "guardian.added"]));

  const profile = `/admin/deportistas/${athlete.id}`;
  const card = page.getByRole("region", { name: "Acudientes" });
  await page.goto(profile);
  await expect(page.getByText("Estos datos los registró la academia.")).toBeVisible();
  await expect(card.getByRole("link", { name: "Llamar a Marta Ruiz" })).toHaveAttribute("href", "tel:+573105550102");
  await page.goto(`${profile}?tab=terminos`);
  await expect(page.getByRole("region", { name: "Términos aceptados" }).getByText("Pendiente")).toHaveCount(2);

  // Her first login: somebody else accepts, so that person is the main guardian and hers stays (L101).
  const context = await browser.newContext();
  const hers = await context.newPage();
  await login(hers, athlete.username, document, /\/bienvenida\/terminos$/);
  await hers.getByRole("radiogroup", { name: "¿Quién acepta los términos?" }).getByText("Otra persona").click();
  await expect(hers.getByText("Marta Ruiz sigue como segundo acudiente.")).toBeVisible();
  await expect(field(hers, "Primer nombre")).toHaveValue("");
  await field(hers, "Primer nombre").fill("Carlos");
  await field(hers, "Primer apellido").fill("Ramírez");
  await field(hers, "Número de documento").fill("80123456");
  await field(hers, "Parentesco").selectOption("Padre");
  for (const box of await hers.getByRole("checkbox").all()) await box.click();
  await press(hers, "Aceptar y continuar");
  await expect(hers).toHaveURL(/\/bienvenida\/fotos-y-videos$/);
  await hers.getByText("No autorizo", { exact: true }).click();
  await press(hers, "Guardar respuesta");
  await expect(hers).toHaveURL(/\/bienvenida\/datos$/);
  await expect(hers.getByRole("heading", { name: "Tus datos" })).toBeVisible();
  await expect(field(hers, "Fecha de nacimiento")).toHaveValue("2014-03-14");
  await press(hers, "Continuar");
  // The step is saved on the server; closing before the next one shows would cut it short.
  await expect(hers.getByText("Paso 2 de 6 · Contacto")).toBeVisible();
  await context.close();

  // What the admin reads now.
  await page.goto(profile);
  await expect(page.getByText("Todavía no termina su primer ingreso")).toBeVisible();
  await expect(card).toContainText("Segundo acudienteMarta RuizMadre · 310 555 0102");
  await page.goto(`${profile}?tab=terminos`);
  const terms = page.getByRole("region", { name: "Términos aceptados" });
  await expect(terms.getByText("Aceptada", { exact: true })).toHaveCount(2);
  await expect(terms).toContainText("por el acudiente Carlos Ramírez (Padre)");
});

test("the record of an athlete who finished her first login, on phone and desktop", async ({ page }) => {
  const client = serviceClient();
  const athlete = await createAccount(client, { username: `e2erecath${runSuffix()}`, role: "athlete" });
  try {
    const health = await client.from("health_data").upsert({ profile_id: athlete.id, allergies: "Penicilina" });
    if (health.error) throw new Error(health.error.message);
    await login(page, admin.username, admin.password, /\/admin$/);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/admin/deportistas/${athlete.id}`);
      await expect(page.getByRole("link", { name: "Llamar al contacto de emergencia" })).toBeVisible();
      await expect(page.getByRole("main")).not.toContainText("Penicilina");
      await check(page, `datos-${width}`);
      await page.getByRole("navigation", { name: "Secciones del perfil" }).getByRole("link", { name: "Salud" }).click();
      await expect(page.getByRole("region", { name: "Información de salud" })).toContainText("Penicilina");
      await check(page, `salud-${width}`);
      await page.goto(`/admin/deportistas/${athlete.id}?tab=terminos`);
      await expect(page.getByRole("region", { name: "Términos aceptados" })).toContainText("por la deportista");
      for (const [tab, name] of [["personalizados", "Personalizados"], ["documentos", "Documentos"], ["terminos", "Términos"]]) {
        await page.goto(`/admin/deportistas/${athlete.id}?tab=${tab}`);
        const open = page.getByRole("navigation", { name: "Secciones del perfil" }).getByRole("link", { name });
        await expect(open).toHaveAttribute("aria-current", "page");
        await expect(open).toBeInViewport({ ratio: 1 });
      }
      await check(page, `terminos-${width}`);
    }
  } finally {
    await cleanup(client, [athlete]);
  }
});

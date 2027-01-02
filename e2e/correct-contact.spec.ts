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
import { personalDataOf } from "./support/onboarding";

/*
 * The admin corrects the contact, the guardians and the emergency contact of an athlete (ADR-0036,
 * L96) against a LOCAL Supabase. Who can, and when, is covered by
 * supabase/tests/39_correct_athlete_contact.sql. Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let admin: TestAccount;
let athlete: TestAccount;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  admin = await createAccount(client, { username: `e2ecoradmin${suffix}`, role: "admin" });
  athlete = await createAccount(client, { username: `e2ecorath${suffix}`, role: "athlete" });
  const minor = await client.from("profiles").update({ is_minor: true }).eq("id", athlete.id);
  const guardian = await client.from("guardians").insert({
    athlete_id: athlete.id,
    full_name: "Marta Gómez Ruiz",
    relationship: "Madre",
    phone: "3100000001",
    is_primary: true,
  });
  const failed = minor.error ?? guardian.error;
  if (failed) throw new Error(failed.message);
});

test.afterAll(async () => {
  await cleanup(serviceClient(), [admin, athlete].filter(Boolean));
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
  if (dir) await page.screenshot({ path: `${dir}/latinpro-corregir-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Free space under the text of each row of "Datos", and between it and its action. */
async function expectRoomInRows(page: Page) {
  const rows = await page.getByRole("region", { name: "Datos", exact: true }).getByRole("listitem").evaluateAll((items) =>
    items.flatMap((item) => {
      const [text, action] = [item.querySelector("div"), item.querySelector(":scope > a")];
      if (!text || !action || !item.nextElementSibling) return [];
      const box = text.getBoundingClientRect();
      const under = item.getBoundingClientRect().bottom - box.bottom;
      return [{ name: text.textContent, under, beside: action.getBoundingClientRect().left - box.right }];
    }),
  );
  expect(rows.length).toBeGreaterThan(0);
  // The compact scale (ADR-0042): 8 px under a row at least, and 12 px beside its text.
  expect(rows.filter(({ under, beside }) => under < 8 || beside < 11.5)).toEqual([]);
}

const form = (page: Page) => page.locator("form:visible");
const field = (page: Page, label: string) => form(page).getByLabel(label, { exact: true });
const save = (page: Page) => form(page).getByRole("button", { name: "Guardar" }).click();

for (const width of [390, 834, 1440]) {
  test(`the three forms and the record at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, admin, /\/admin$/);
    const profile = `/admin/deportistas/${athlete.id}`;
    await page.goto(profile);
    await expect(page.getByRole("link", { name: "Corregir contacto de emergencia" })).toBeVisible();
    await expectRoomInRows(page);
    await check(page, `ficha-${width}`);
    for (const section of ["contacto", "acudiente", "emergencia"]) {
      await page.goto(`${profile}/corregir/${section}`);
      await expect(form(page)).toBeVisible();
      await expectAlignedFields(page);
      await check(page, `${section}-${width}`);
    }
  });
}

test("the admin corrects her record, and nobody overwrites what somebody else just saved", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const profile = `/admin/deportistas/${athlete.id}`;
  await login(page, admin, /\/admin$/);
  await page.goto(profile);

  await page.getByRole("link", { name: "Corregir contacto de emergencia" }).click();
  // Her record also has a form, with the same names.
  await expect(page).toHaveURL(`${profile}/corregir/emergencia`);
  await field(page, "Primer nombre").fill("Rosa");
  await field(page, "Primer apellido").fill("Díaz");
  await field(page, "Segundo apellido").fill("");
  await field(page, "Celular").fill("311 222 3344");
  await save(page);
  await expect(page).toHaveURL(profile);
  await expect(page.getByRole("region", { name: "Contacto de emergencia" })).toContainText("Rosa Díaz311 222 3344");

  await page.getByRole("link", { name: "Corregir acudientes" }).click();
  await expect(page).toHaveURL(`${profile}/corregir/acudiente`);
  await expect(field(page, "Nombre")).toHaveAttribute("readonly");
  await field(page, "Celular").fill("320 000 0000");

  // Meanwhile, she changes the same phone in "Mi cuenta".
  const context = await browser.newContext();
  const hers = await context.newPage();
  await login(hers, athlete, /\/deportista$/);
  await hers.goto("/deportista/mi-cuenta");
  await expect(hers.getByRole("link", { name: "Editar Contacto de emergencia" })).toContainText("Rosa Díaz · 311 222 3344");
  await hers.goto("/deportista/mi-cuenta/acudiente");
  await field(hers, "Celular").fill("315 555 5555");
  await save(hers);
  await expect(hers).toHaveURL("/deportista/mi-cuenta");
  await context.close();

  await save(page);
  await expect(form(page).getByRole("alert")).toContainText("Alguien más cambió estos datos");
  await check(page, "cambio");
  await form(page).getByRole("button", { name: "Cargar los datos actuales" }).click();
  await expect(field(page, "Celular")).toHaveValue("3155555555");
  await field(page, "Celular").fill("320 000 0000");
  await save(page);
  await expect(page.getByRole("region", { name: "Acudientes" })).toContainText("320 000 0000");

  const saved = await personalDataOf(serviceClient(), athlete.id);
  expect(saved.personal).toMatchObject({ emergency_name: "Rosa Díaz", emergency_phone: "3112223344", birth_date: "2000-01-01" });
  expect(saved.guardians).toMatchObject([{ full_name: "Marta Gómez Ruiz", phone: "3200000000", is_primary: true }]);

  // Not a section of hers that an admin corrects.
  expect((await page.goto(`${profile}/corregir/salud`))?.status()).toBeLessThan(500);
  await expect(form(page)).toHaveCount(0);
});

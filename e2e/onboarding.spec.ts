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
import {
  consentsOf,
  createFirstLoginAccount,
  personalDataOf,
  publishNewTermsVersion,
} from "./support/onboarding";

/*
 * First-login onboarding (S9; ADR-0021, ADR-0022) against a LOCAL Supabase. Skipped
 * when the local env is not set (see e2e/support/local-supabase.ts).
 * Set E2E_SCREENSHOT_DIR to save the screenshots of every step.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const TERMS = /\/bienvenida\/terminos$/;
const DATA = /\/bienvenida\/datos$/;
const USER_AGENT = "LatinProE2E/1.0 (onboarding)";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];

test.afterAll(async () => {
  if (created.length) await cleanup(serviceClient(), created);
});

async function firstLogin(spec: { prefix: string; role: TestAccount["role"]; minor?: boolean }) {
  const account = await createFirstLoginAccount(serviceClient(), {
    username: `${spec.prefix}${runSuffix()}`,
    role: spec.role,
    minor: spec.minor,
  });
  created.push(account);
  return account;
}

async function login(page: Page, account: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function expectNoAxeViolations(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-onb-impl-${shot}.png`, fullPage: true });
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const summary = (page: Page) => page.getByRole("main").getByRole("alert");

test.describe("minor athlete", () => {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    test.describe(`at ${width}px`, () => {
      test.use({ viewport: { width, height }, userAgent: USER_AGENT });

      test("first login: guardian terms, every data step with errors, then home", async ({ page }) => {
        test.setTimeout(120_000);
        const ip = randomIp();
        await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
        const athlete = await firstLogin({ prefix: "e2eonbmenor", role: "athlete", minor: true });

        // Terms: minor variant, guardian data with the acceptance.
        await login(page, athlete);
        await expect(page).toHaveURL(TERMS);
        await expect(page.getByRole("heading", { level: 1, name: "Términos y condiciones" })).toBeVisible();
        await expect(
          page.getByText("Como la deportista es menor de edad, los términos los acepta su acudiente."),
        ).toBeVisible();
        await expect(page.getByText(/correo/i)).toHaveCount(0);
        await expectNoAxeViolations(page, `terminos-menor-${width}`);

        await page.getByRole("button", { name: "Aceptar y continuar" }).click();
        await expect(summary(page)).toContainText("Revisa los campos marcados:");
        await expect(field(page, "Nombre completo del acudiente")).toHaveAccessibleDescription(
          "Escribe el nombre completo del acudiente.",
        );
        await expectNoAxeViolations(page, `terminos-menor-errores-${width}`);

        await page.getByRole("button", { name: "Leer el texto completo" }).click();
        const fullText = page.getByRole("dialog", { name: "Texto completo" });
        await expect(fullText.getByText("Texto pendiente de revisión legal.")).toHaveCount(2);
        await expectNoAxeViolations(page, `terminos-texto-completo-${width}`);
        await fullText.getByRole("button", { name: "Entendido" }).click();
        await expect(fullText).toBeHidden();

        await field(page, "Nombre completo del acudiente").fill("Marta Gómez Ruiz");
        await field(page, "Tipo de documento").selectOption("CC");
        await field(page, "Número de documento").fill("52123456");
        await field(page, "Parentesco").selectOption("Madre");
        await page.getByRole("checkbox", { name: "Acepto los términos como acudiente responsable" }).check();
        await page.getByRole("checkbox", { name: "Autorizo el tratamiento de los datos de la deportista" }).check();
        await page
          .getByRole("checkbox", { name: "Declaro que actúo como representante legal de la deportista" })
          .check();
        await page.getByRole("button", { name: "Aceptar y continuar" }).click();
        await expect(page).toHaveURL(DATA);

        const consents = await consentsOf(serviceClient(), athlete.id);
        expect(consents.map((c) => c.legal_documents.kind).sort()).toEqual(["data_policy", "terms"]);
        for (const consent of consents) {
          expect(consent).toMatchObject({
            ip,
            user_agent: USER_AGENT,
            guardian_full_name: "Marta Gómez Ruiz",
            guardian_doc_type: "CC",
            guardian_doc_number: "52123456",
            guardian_relationship: "Madre",
            declaration_accepted: true,
          });
        }

        // Paso 1: identidad.
        await expect(page.getByText("Paso 1 de 6 · Identidad")).toBeVisible();
        await expect(page.getByText(/disciplina|correo/i)).toHaveCount(0);
        await expectNoAxeViolations(page, `datos-identidad-${width}`);
        await page.getByRole("button", { name: "Continuar" }).click();
        await expect(field(page, "Fecha de nacimiento")).toHaveAccessibleDescription(
          "Escribe la fecha de nacimiento.",
        );
        await expectNoAxeViolations(page, `datos-identidad-errores-${width}`);
        await field(page, "Fecha de nacimiento").fill("2014-03-14");
        await page.getByRole("button", { name: "Continuar" }).click();

        // Paso 2: contacto (progress is saved: a reload resumes here).
        await expect(page.getByText("Paso 2 de 6 · Contacto")).toBeVisible();
        await page.reload();
        await expect(page.getByText("Paso 2 de 6 · Contacto")).toBeVisible();
        await page.getByRole("button", { name: "Continuar" }).click();
        await expect(field(page, "Ciudad")).toHaveAccessibleDescription("Escribe la ciudad.");
        await expectNoAxeViolations(page, `datos-contacto-errores-${width}`);
        await field(page, "Dirección").fill("Carrera 5 # 10-20");
        await field(page, "Barrio").fill("Centro");
        await field(page, "Ciudad").fill("Fusagasugá");
        await page.getByRole("button", { name: "Continuar" }).click();

        // Paso 3: acudiente, prefilled from the consent.
        await expect(page.getByText("Paso 3 de 6 · Acudiente")).toBeVisible();
        await expect(field(page, "Nombre completo del acudiente")).toHaveValue("Marta Gómez Ruiz");
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Celular del acudiente")).toHaveAccessibleDescription(
          "Escribe el celular del acudiente.",
        );
        await expectNoAxeViolations(page, `datos-acudiente-errores-${width}`);
        await field(page, "Celular del acudiente").fill("310 123 4567");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 4: emergencia.
        await expect(page.getByText("Paso 4 de 6 · Emergencia")).toBeVisible();
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Celular de emergencia")).toHaveAccessibleDescription(
          "Escribe el celular de emergencia.",
        );
        await expectNoAxeViolations(page, `datos-emergencia-errores-${width}`);
        await field(page, "Nombre de contacto de emergencia").fill("Tía Laura");
        await field(page, "Celular de emergencia").fill("3209876543");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 5: salud (optional, sensitive).
        await expect(page.getByText("Paso 5 de 6 · Salud")).toBeVisible();
        await expect(page.getByText("Son datos sensibles. Es opcional.", { exact: false })).toBeVisible();
        await field(page, "Alergias").fill("x".repeat(501));
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Alergias")).toHaveAccessibleDescription("Escribe máximo 500 caracteres.");
        await expectNoAxeViolations(page, `datos-salud-errores-${width}`);
        await field(page, "Alergias").fill("Polen");
        await field(page, "Tipo de sangre").selectOption("O+");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 6: resumen.
        await expect(page.getByText("Paso 6 de 6 · Resumen")).toBeVisible();
        await expectNoAxeViolations(page, `datos-resumen-${width}`);
        await page.getByRole("button", { name: "Confirmar datos" }).click();
        await expect(page).toHaveURL(/\/deportista$/);

        const stored = await personalDataOf(serviceClient(), athlete.id);
        expect(stored.personal).toMatchObject({
          birth_date: "2014-03-14",
          address: "Carrera 5 # 10-20",
          neighborhood: "Centro",
          city: "Fusagasugá",
          emergency_name: "Tía Laura",
          emergency_phone: "3209876543",
          phone: null,
        });
        expect(stored.personal?.completed_at).toBeTruthy();
        expect(stored.health).toMatchObject({ allergies: "Polen", blood_type: "O+", eps: null });
        expect(stored.guardians).toEqual([
          {
            full_name: "Marta Gómez Ruiz",
            doc_type: "CC",
            doc_number: "52123456",
            relationship: "Madre",
            phone: "3101234567",
            is_primary: true,
          },
        ]);

        // Done: /bienvenida sends her home.
        await page.goto("/bienvenida/terminos");
        await expect(page).toHaveURL(/\/deportista$/);
      });
    });
  }
});

test("adult athlete: adult terms, 5 data steps without guardian", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  const athlete = await firstLogin({ prefix: "e2eonbadulta", role: "athlete" });
  await login(page, athlete);
  await expect(page).toHaveURL(TERMS);
  await expect(page.getByText("Revisa y acepta los términos y la política de datos para continuar.")).toBeVisible();
  await expect(page.getByLabel("Nombre completo del acudiente")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Acepto los términos y condiciones" }).check();
  await page.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" }).check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(DATA);
  await expect(page.getByText("Paso 1 de 5 · Identidad")).toBeVisible();

  // The private area stays closed until the personal data is complete.
  await page.goto("/deportista");
  await expect(page).toHaveURL(DATA);

  const consents = await consentsOf(serviceClient(), athlete.id);
  expect(consents).toHaveLength(2);
  expect(consents.every((c) => c.guardian_full_name === null && !c.declaration_accepted)).toBe(true);
});

for (const role of ["coach", "admin"] as const) {
  test(`${role}: accepts the terms on the first login and lands on her home`, async ({ page }) => {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
    const account = await firstLogin({ prefix: `e2eonb${role}`, role });
    await login(page, account);
    await expect(page).toHaveURL(TERMS);
    await page.goto(role === "coach" ? "/entrenador" : "/admin");
    await expect(page).toHaveURL(TERMS);
    await page.getByRole("checkbox", { name: "Acepto los términos y condiciones" }).check();
    await page.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" }).check();
    await page.getByRole("button", { name: "Aceptar y continuar" }).click();
    await expect(page).toHaveURL(role === "coach" ? /\/entrenador$/ : /\/admin$/);
  });
}

test("a new published version of the terms must be accepted again", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  const client = serviceClient();
  const athlete = await createAccount(client, { username: `e2eonbversion${runSuffix()}`, role: "athlete" });
  created.push(athlete);

  await login(page, athlete);
  await expect(page).toHaveURL(/\/deportista$/);

  const version = await publishNewTermsVersion(client, athlete.id);
  await page.goto("/deportista");
  await expect(page).toHaveURL(TERMS);
  await expect(page.getByRole("heading", { level: 1, name: "Hay cambios en los términos" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await expectNoAxeViolations(page, "terminos-nueva-version");

  await page.getByRole("checkbox", { name: `Acepto la versión ${version} de los términos y condiciones` }).check();
  await page.getByRole("checkbox", { name: /política de tratamiento de datos/ }).check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(/\/deportista$/);

  const consents = await consentsOf(client, athlete.id);
  expect(consents.some((c) => c.legal_documents.kind === "terms" && c.legal_documents.version === version)).toBe(true);
});

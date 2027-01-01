import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { watchAlerts } from "./support/alerts";
import {
  type TestAccount,
  cleanup,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { fakePush } from "./support/notices";
import { expectAlignedFields } from "./support/form-layout";
import { consentsOf, createFirstLoginAccount, imageAnswersOf, personalDataOf } from "./support/onboarding";
import { drawSignature } from "./support/signature";

/*
 * First-login onboarding (S9; ADR-0021, ADR-0022) against a LOCAL Supabase. Skipped
 * when the local env is not set (see e2e/support/local-supabase.ts).
 * Set E2E_SCREENSHOT_DIR to save the screenshots of every step.
 *
 * Publishing a new terms version changes what every account must accept, so that
 * test lives in terms-version.spec.ts and runs alone after every other spec
 * (playwright.config.ts).
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const TERMS = /\/bienvenida\/terminos$/;
const IMAGE = /\/bienvenida\/fotos-y-videos$/;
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
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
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
        await fakePush(page, { permission: "denied" });
        const alertsSeen = await watchAlerts(page);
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
        await expect(field(page, "Primer nombre")).toHaveAccessibleDescription("Escribe el primer nombre.");
        await expect(field(page, "Primer apellido")).toHaveAccessibleDescription("Escribe el primer apellido.");
        await expectAlignedFields(page);
        await expectNoAxeViolations(page, `terminos-menor-errores-${width}`);

        await page.getByRole("button", { name: "Leer el texto completo" }).click();
        const fullText = page.getByRole("dialog", { name: "Texto completo" });
        await expect(fullText.getByText("Texto pendiente de revisión legal.")).toHaveCount(2);
        await expectNoAxeViolations(page, `terminos-texto-completo-${width}`);
        await fullText.getByRole("button", { name: "Entendido" }).click();
        await expect(fullText).toBeHidden();

        await field(page, "Primer nombre").fill("Marta");
        await field(page, "Primer apellido").fill("Gómez");
        await field(page, "Segundo apellido").fill("Ruiz");
        await field(page, "Tipo de documento").selectOption("CC");
        await field(page, "Número de documento").fill("52123456");
        await field(page, "Parentesco").selectOption("Madre");
        await page.getByRole("checkbox", { name: "Acepto los términos como acudiente responsable" }).check();
        await page.getByRole("checkbox", { name: "Autorizo el tratamiento de los datos de la deportista" }).check();
        await page
          .getByRole("checkbox", { name: "Declaro que actúo como representante legal de la deportista" })
          .check();
        await page.getByRole("button", { name: "Aceptar y continuar" }).click();
        await expect(page).toHaveURL(IMAGE);

        const consents = await consentsOf(serviceClient(), athlete.id);
        expect(consents.map((c) => c.legal_documents.kind).sort()).toEqual(["data_policy", "terms"]);
        for (const consent of consents) {
          expect(consent).toMatchObject({
            ip,
            user_agent: USER_AGENT,
            guardian_full_name: "Marta Gómez Ruiz",
            guardian_first_name: "Marta",
            guardian_second_name: null,
            guardian_first_surname: "Gómez",
            guardian_second_surname: "Ruiz",
            guardian_doc_type: "CC",
            guardian_doc_number: "52123456",
            guardian_relationship: "Madre",
            declaration_accepted: true,
          });
        }

        // Photos and videos: apart from the terms, with nothing chosen (ADR-0040).
        await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
        await page.getByRole("button", { name: "Guardar respuesta" }).click();
        await expect(summary(page)).toContainText("Respuesta: Elige una respuesta.");
        await expectNoAxeViolations(page, `fotos-errores-${width}`);
        await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos de la deportista").click();
        await expectNoAxeViolations(page, `fotos-menor-${width}`);
        await page.getByRole("button", { name: "Guardar respuesta" }).click();
        await expect(summary(page)).toContainText("Firma: Falta la firma.");
        await drawSignature(page);
        await expectNoAxeViolations(page, `fotos-firmada-${width}`);
        await page.getByRole("checkbox", { name: "Soy Marta Gómez Ruiz (Madre), representante legal de la deportista" }).check();
        await page.getByRole("checkbox", { name: /escuché su opinión/ }).check();
        await page.getByRole("button", { name: "Guardar respuesta" }).click();
        await expect(page).toHaveURL(DATA);
        expect(await imageAnswersOf(serviceClient(), athlete.id)).toEqual([
          {
            id: expect.any(Number),
            authorized: true,
            ip,
            declaration_accepted: true,
            opinion_heard: true,
            signer_name: "Marta Gómez Ruiz",
            signature_method: "drawn",
          },
        ]);

        // Paso 1: identidad.
        await expect(page.getByText("Paso 1 de 6 · Identidad")).toBeVisible();
        await expect(page.getByText(/disciplina|correo/i)).toHaveCount(0);
        await expectNoAxeViolations(page, `datos-identidad-${width}`);
        await page.getByRole("button", { name: "Continuar" }).click();
        await expect(field(page, "Fecha de nacimiento")).toHaveAccessibleDescription(
          "Escribe la fecha de nacimiento.",
        );
        await expectAlignedFields(page);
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
        await expectAlignedFields(page);
        await field(page, "Tipo de vía").selectOption("Carrera");
        await field(page, "Número de la vía").fill("7");
        await field(page, "Letra de la vía").fill("a bis");
        await field(page, "Número después del #").fill("12");
        await field(page, "Letra después del #").fill("B");
        await field(page, "Placa (número después del guion)").fill("30");
        await field(page, "Tipo de vivienda").selectOption("Conjunto residencial");
        await field(page, "Nombre del conjunto").fill("Altos del Bosque");
        await field(page, "Torre o bloque").fill("3");
        await field(page, "Casa o apartamento").fill("Apto 502");
        await expect(
          page.getByText("Carrera 7A Bis # 12B - 30, Conjunto Altos del Bosque, Torre 3, Apto 502"),
        ).toBeVisible();
        await expectAlignedFields(page);
        if (width < 700) {
          // The narrowest phone: the short fields still share their line.
          const viewport = page.viewportSize()!;
          await page.setViewportSize({ width: 360, height: viewport.height });
          await expectAlignedFields(page);
          const [tower, floor] = await Promise.all(
            ["Torre o bloque", "Piso"].map((name) => field(page, name).boundingBox()),
          );
          expect(tower!.y).toBe(floor!.y);
          await page.setViewportSize(viewport);
        }
        await expectNoAxeViolations(page, `datos-contacto-lleno-${width}`);
        await field(page, "Barrio").fill("Centro");
        await field(page, "Ciudad").fill("Fusagasugá");
        await page.getByRole("button", { name: "Continuar" }).click();

        // Paso 3: acudiente, who accepted is known and only her phone is asked (L101).
        await expect(page.getByText("Paso 3 de 6 · Acudiente")).toBeVisible();
        await expect(field(page, "Nombre")).toHaveValue("Marta Gómez Ruiz");
        await expect(field(page, "Nombre")).not.toBeEditable();
        await expect(field(page, "Parentesco")).toHaveValue("Madre");
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Celular")).toHaveAccessibleDescription("Escribe el celular del acudiente.");
        await expectAlignedFields(page);
        await expectNoAxeViolations(page, `datos-acudiente-errores-${width}`);
        await field(page, "Celular").fill("310 123 4567");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 4: emergencia.
        await expect(page.getByText("Paso 4 de 6 · Emergencia")).toBeVisible();
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Celular")).toHaveAccessibleDescription("Escribe el celular de emergencia.");
        await expectAlignedFields(page);
        await expectNoAxeViolations(page, `datos-emergencia-errores-${width}`);
        await field(page, "Primer nombre").fill("Laura");
        await field(page, "Primer apellido").fill("Gómez");
        await field(page, "Celular").fill("3209876543");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 5: salud (optional, sensitive).
        await expect(page.getByText("Paso 5 de 6 · Salud")).toBeVisible();
        await expect(page.getByText("Son datos sensibles. Es opcional.", { exact: false })).toBeVisible();
        // Each switch starts off, and turned on asks for the injury and its date (L104).
        await expect(page.getByRole("switch", { checked: false })).toHaveCount(2);
        await expectNoAxeViolations(page, `datos-salud-${width}`);
        await page.getByRole("switch", { name: "¿Tienes o tuviste alguna lesión?" }).click();
        await page.getByRole("switch", { name: "¿Tienes alguna condición médica?" }).click();
        await field(page, "Alergias").fill("x".repeat(501));
        await page.getByRole("button", { name: "Siguiente" }).click();
        await expect(field(page, "Alergias")).toHaveAccessibleDescription("Escribe máximo 500 caracteres.");
        await expect(field(page, "Nombre de la lesión")).toHaveAccessibleDescription("Escribe el nombre de la lesión.");
        await expectAlignedFields(page);
        await expectNoAxeViolations(page, `datos-salud-errores-${width}`);
        // Correcting a field does not take her out of it.
        await field(page, "Nombre de la lesión").pressSequentially("Esguince");
        await expect(field(page, "Nombre de la lesión")).toHaveValue("Esguince");
        await field(page, "Mes").selectOption("Octubre");
        await field(page, "Año").selectOption("2025");
        await page.getByRole("button", { name: "Agregar otra lesión" }).click();
        const second = page.getByRole("group", { name: "Lesión 2" });
        await expect(second.getByLabel("Nombre de la lesión")).toBeFocused();
        await second.getByLabel("Nombre de la lesión").fill("Fractura de muñeca");
        await second.getByLabel("Mes", { exact: true }).selectOption("No lo recuerdo");
        await second.getByLabel("Año", { exact: true }).selectOption("2024");
        await expect(second.getByLabel("Día", { exact: true })).toBeDisabled();
        await field(page, "¿Cuál o cuáles?").fill("Asma");
        await field(page, "Alergias").fill("Polen");
        await expectAlignedFields(page);
        if (width < 700) {
          const viewport = page.viewportSize()!;
          await page.setViewportSize({ width: 360, height: viewport.height });
          await expectAlignedFields(page);
          await page.setViewportSize(viewport);
        }
        await expectNoAxeViolations(page, `datos-salud-lleno-${width}`);
        await field(page, "Tipo de sangre").selectOption("O+");
        await page.getByRole("button", { name: "Siguiente" }).click();

        // Paso 6: resumen.
        await expect(page.getByText("Paso 6 de 6 · Resumen")).toBeVisible();
        await expectNoAxeViolations(page, `datos-resumen-${width}`);
        await page.getByRole("button", { name: "Confirmar datos" }).click();
        await expect(page).toHaveURL(/\/deportista$/);
        // From the login to her home, no step that went well showed a failure on the way.
        expect((await alertsSeen()).filter((text) => text.startsWith("No pudimos"))).toEqual([]);

        const stored = await personalDataOf(serviceClient(), athlete.id);
        expect(stored.personal).toMatchObject({
          birth_date: "2014-03-14",
          address: "Carrera 7A Bis # 12B - 30, Conjunto Altos del Bosque, Torre 3, Apto 502",
          address_road_type: "carrera",
          address_road_number: "7",
          address_road_suffix: "A Bis",
          address_cross_number: "12",
          address_cross_suffix: "B",
          address_plate: "30",
          address_place_type: "complex",
          address_place_name: "Altos del Bosque",
          address_tower: "3",
          address_unit: "Apto 502",
          neighborhood: "Centro",
          city: "Fusagasugá",
          emergency_name: "Laura Gómez",
          emergency_first_name: "Laura",
          emergency_first_surname: "Gómez",
          emergency_phone: "3209876543",
          phone: null,
        });
        expect(stored.personal?.completed_at).toBeTruthy();
        expect(stored.health).toMatchObject({ allergies: "Polen", blood_type: "O+", eps: null });
        expect(stored.guardians).toEqual([
          {
            full_name: "Marta Gómez Ruiz",
            first_name: "Marta",
            second_name: null,
            first_surname: "Gómez",
            second_surname: "Ruiz",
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
  // Goes past the last, optional step: the notices of the phone (e2e/notices.spec.ts).
  await fakePush(page, { permission: "denied" });
  const athlete = await firstLogin({ prefix: "e2eonbadulta", role: "athlete" });
  await login(page, athlete);
  await expect(page).toHaveURL(TERMS);
  await expect(page.getByText("Revisa y acepta los términos y la política de datos para continuar.")).toBeVisible();
  await expect(page.getByText("Datos del acudiente")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Acepto los términos y condiciones" }).check();
  await page.getByRole("checkbox", { name: "Acepto la política de tratamiento de datos" }).check();
  await page.getByRole("button", { name: "Aceptar y continuar" }).click();
  await expect(page).toHaveURL(IMAGE);
  await expect(page.getByText("Este permiso es aparte de los términos y lo decides tú.")).toBeVisible();
  // Without an answer she goes on, and the academy has none.
  await page.getByRole("button", { name: "Responder después" }).click();
  await expect(page).toHaveURL(DATA);
  expect(await imageAnswersOf(serviceClient(), athlete.id)).toEqual([]);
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
    // Goes past the last, optional step: the notices of the phone (e2e/notices.spec.ts).
    await fakePush(page, { permission: "denied" });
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

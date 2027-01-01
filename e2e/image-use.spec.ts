import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import {
  type TestAccount,
  answerImageUse,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { completeWithoutAnswer, createFirstLoginAccount, imageAnswersOf } from "./support/onboarding";
import { drawSignature, inkOf, signWithFinger, signatureImage } from "./support/signature";

/*
 * Permission to publish photos and videos (ADR-0040) against a LOCAL Supabase: how she signs it and
 * withdraws it in "Documentos", with the finger or with an image, what her record says, and what the admin reads before publishing. The first login is in onboarding.spec.ts
 * and the rules of the database in supabase/tests/37_image_use.sql. Set E2E_SCREENSHOT_DIR to save
 * the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const WIDTHS = [390, 834, 1280];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const created: TestAccount[] = [];

async function account(prefix: string, role: TestAccount["role"]) {
  const made = await createAccount(serviceClient(), { username: `${prefix}${runSuffix()}`, role });
  created.push(made);
  return made;
}

test.afterAll(async () => {
  if (created.length) await cleanup(serviceClient(), created);
});

async function login(page: Page, { username, password }: TestAccount, home: RegExp) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-fotos-${shot}.png`, fullPage: true });
  await expect(page).toHaveTitle(/\S/);
  // Nothing wider than the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Leaves the account as if nobody had been asked yet. */
async function pending(prefix: string) {
  const made = await createFirstLoginAccount(serviceClient(), { username: `${prefix}${runSuffix()}`, role: "athlete" });
  created.push(made);
  await completeWithoutAnswer(serviceClient(), made.id);
  return made;
}

test("she leaves it for later, signs it in 'Documentos', withdraws it, and the record stays", async ({ page }) => {
  const client = serviceClient();
  const athlete = await pending("e2efotos");
  const save = () => page.getByRole("button", { name: "Guardar", exact: true }).click();
  const documents = page.getByRole("region", { name: "Documentos", exact: true });
  const row = documents.getByRole("listitem").filter({ hasText: "Permiso para usar fotos y videos" });
  const sign = row.getByRole("link", { name: "Firmar Permiso para usar fotos y videos" });

  await login(page, athlete, /\/bienvenida\/fotos-y-videos$/);
  await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos míos").click();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `firma-vacia-${width}`);
  }
  // Signing is never required to go on, and it is asked only once.
  await page.getByRole("button", { name: "Firmar después" }).click();
  await expect(page).toHaveURL(/\/deportista$/);
  await expect(page.getByRole("region", { name: "Documentos", exact: true })).toContainText(/Te faltan? \d+/);
  await page.goto("/deportista/documentos");
  await expect(row).toContainText("Pendiente");
  await check(page, "documentos-pendiente");

  await sign.click();
  await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos míos").click();
  await save();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Firma: Falta la firma.");
  await drawSignature(page);
  // Turning the phone keeps the signature.
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("img", { name: "Tu firma" })).toBeVisible();
    await check(page, `firma-dibujada-${width}`);
  }
  await save();
  await expect(page).toHaveURL(/\/documentos$/);
  await expect(row).toContainText("Con permiso");

  const [signed] = await imageAnswersOf(client, athlete.id);
  expect(signed).toMatchObject({ authorized: true, signature_method: "drawn" });
  const record = await page.request.get(`/api/permiso-fotos/${signed.id}`);
  expect(record.headers()["content-type"]).toBe("application/pdf");
  expect((await record.body()).subarray(0, 5).toString()).toBe("%PDF-");

  await row.getByRole("link", { name: "Abrir Permiso para usar fotos y videos" }).click();
  await page.getByText("No autorizo", { exact: true }).click();
  await save();
  await expect(row).toContainText("Permiso retirado");
  expect((await page.request.get(`/api/permiso-fotos/${signed.id}`)).status()).toBe(200);

  // Again, now with an image of the signature.
  await row.getByRole("link", { name: "Abrir Permiso para usar fotos y videos" }).click();
  await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos míos").click();
  await page.locator('input[type="file"]').setInputFiles({ name: "firma.png", mimeType: "image/png", buffer: await signatureImage() });
  await expect(page.getByRole("img", { name: "Tu firma" })).toBeVisible();
  await check(page, "firma-cargada");
  await save();
  await expect(row).toContainText("Con permiso");
  expect((await imageAnswersOf(client, athlete.id)).map((answer) => [answer.authorized, answer.signature_method])).toEqual([
    [true, "drawn"], [false, null], [true, "uploaded"],
  ]);
});

test("a phone: she signs with the finger from side to side, and turning it loses nothing", async ({ browser }) => {
  const athlete = await pending("e2efotosdedo");
  const context = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await login(page, athlete, /\/bienvenida\/fotos-y-videos$/);
  await page.getByText("Autorizo a la academia a tomar y publicar fotos y videos míos").tap();

  const pad = page.locator("canvas");
  await pad.scrollIntoViewIfNeeded();
  expect((await pad.boundingBox())!.width).toBeGreaterThanOrEqual(318);
  const scrolled = () => page.evaluate(() => window.scrollY);
  const before = await scrolled();
  await signWithFinger(page);
  // The page did not move with the finger.
  expect(await scrolled()).toBe(before);
  const ink = await inkOf(page);
  expect(ink.share).toBeGreaterThan(0.005);
  await check(page, "firma-dedo-320");

  for (const viewport of [{ width: 640, height: 320 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(viewport);
    await expect(async () => {
      const { width } = (await pad.boundingBox())!;
      const turned = await inkOf(page);
      // As many pixels as the screen has, and the same strokes in the same place, not stretched.
      expect(turned.pixels).toBe(Math.round(width * 3));
      for (const side of ["left", "right", "top", "bottom"] as const) expect(turned[side]).toBeCloseTo(ink[side], 1);
    }).toPass();
  }
  await page.getByRole("button", { name: "Borrar" }).tap();
  expect((await inkOf(page)).share).toBe(0);
  await signWithFinger(page);
  await expect(page.getByText("La firma está lista")).toBeAttached();
  await page.getByRole("button", { name: "Guardar respuesta" }).tap();
  // Says what the screen shows when it does not go on.
  const refused = page.getByRole("main").getByRole("alert");
  await expect
    .poll(async () => (/\/deportista$/.test(page.url()) ? "home" : `still here: ${await refused.allInnerTexts()}`))
    .toBe("home");
  expect(await imageAnswersOf(serviceClient(), athlete.id)).toMatchObject([{ authorized: true, signature_method: "drawn" }]);
  await context.close();
});

test("nobody else opens the record of her signature", async ({ page }) => {
  const client = serviceClient();
  const hers = await account("e2efotosduena", "athlete");
  await answerImageUse(client, hers.id, true);
  const signed = (await imageAnswersOf(client, hers.id)).at(-1)!;
  const other = await account("e2efotosotra", "athlete");
  const coach = await account("e2efotoscoach", "coach");
  expect((await page.request.get(`/api/permiso-fotos/${signed.id}`)).status()).toBe(404);
  for (const [who, home] of [[other, /\/deportista$/], [coach, /\/entrenador$/]] as const) {
    await page.context().clearCookies();
    await login(page, who, home);
    expect((await page.request.get(`/api/permiso-fotos/${signed.id}`)).status()).toBe(404);
  }
});

test("the admin finds who cannot be published", async ({ page }) => {
  const client = serviceClient();
  const admin = await account("e2efotosadmin", "admin");
  const yes = await account("e2efotossi", "athlete");
  await answerImageUse(client, yes.id, true);
  const withdrawn = await account("e2efotosno", "athlete");
  await answerImageUse(client, withdrawn.id, true);
  await answerImageUse(client, withdrawn.id, false);

  await login(page, admin, /\/admin$/);
  const list = page.getByRole("region", { name: "Lista de deportistas" });
  const rowOf = ({ id }: TestAccount) => list.locator(`a[href="/admin/deportistas/${id}"]`);
  await page.goto("/admin/deportistas?q=e2efotos&fotos=no");
  await expect(rowOf(withdrawn)).toContainText("Permiso retirado");
  await expect(rowOf(yes)).toHaveCount(0);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `lista-${width}`);
  }
  await page.getByRole("group", { name: "Permiso de fotos y videos" }).getByRole("link", { name: "Con permiso" }).click();
  await expect(rowOf(yes)).toContainText("Con permiso");
  await expect(rowOf(withdrawn)).toHaveCount(0);

  await page.goto(`/admin/deportistas/${withdrawn.id}?tab=terminos`);
  await expect(page.getByRole("list", { name: "Estado y plan" })).toContainText("Fotos: sin permiso");
  const card = page.getByRole("region", { name: "Fotos y videos" });
  await expect(card).toContainText("Retiraron el permiso.");
  await expect(card.getByRole("list", { name: "Respuestas" }).getByRole("listitem")).toHaveCount(3);
  await expect(card.getByRole("link", { name: /^Ver constancia/ })).toHaveCount(1);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await check(page, `ficha-${width}`);
  }

  await page.goto("/admin/documentos");
  const asked = page.getByRole("region", { name: "Documentos solicitados" }).getByRole("listitem");
  const permission = asked.filter({ hasText: "Permiso para usar fotos y videos" });
  await expect(permission).toContainText(/Con permiso \d+ de \d+ deportistas/);
  await expect(permission.getByRole("button")).toHaveCount(0);
});

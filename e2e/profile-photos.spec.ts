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
import { PHOTO_FILE, photoObjects, removePhotos } from "./support/photos";

/*
 * Editing a coach and profile photos (ADR-0006, ADR-0014, ADR-0022, ADR-0035) against a
 * LOCAL Supabase: the admin creates a coach with a photo, edits her and removes it; an
 * athlete changes her own and only the admin sees it. Who can read or write each file is
 * covered by supabase/tests/17_profile_photos.sql. Skipped when the local env is not set
 * (see support/local-supabase.ts). Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const COACHES = "/admin/entrenadores";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "athlete", TestAccount>;
const documents: Array<{ docType: "CC" | "TI"; docNumber: string }> = [];
const withPhotos: string[] = [];

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2ephotoadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2ephotocoach${suffix}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2ephotoathlete${suffix}`, role: "athlete" }),
  };
  withPhotos.push(accounts.coach.id, accounts.athlete.id);
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  await removePhotos(client, withPhotos);
  await cleanupDocuments(client, documents);
  await cleanup(client, Object.values(accounts));
});

async function login(page: Page, account: TestAccount, home: RegExp) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

const field = (page: Page, label: string) =>
  page.locator("form:visible").getByLabel(label, { exact: true });

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-foto-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Chooses the photo, checks the crop and confirms it. */
async function cropPhoto(page: Page, button: string, confirm: string, shot: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button }).click();
  await (await chooser).setFiles(PHOTO_FILE);
  const dialog = page.getByRole("dialog", { name: "Ajusta la foto" });
  await dialog.getByRole("slider", { name: "Acercar" }).fill("2");
  await expect(dialog.getByRole("slider", { name: "Mover a los lados" })).toBeEnabled();
  await check(page, shot);
  await dialog.getByRole("button", { name: confirm }).click();
  await expect(dialog).toBeHidden();
}

/** The photo next to `name` is really painted, not only linked. */
async function expectPhotoLoaded(page: Page, container: ReturnType<Page["locator"]>) {
  const image = container.locator("img");
  await expect(image).toHaveCount(1);
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth))
    .toBe(512);
}

test("admin creates a coach with a photo, edits her and removes the photo", async ({ page }) => {
  const client = serviceClient();
  await login(page, accounts.admin, /\/admin$/);
  await page.goto(`${COACHES}/nuevo`);

  const surname = `Foto${letterSuffix()}`;
  const docNumber = randomDocument();
  documents.push({ docType: "CC", docNumber });
  await field(page, "Primer nombre").fill("Laura");
  await field(page, "Primer apellido").fill(surname);
  await field(page, "Número de documento").fill(docNumber);
  await cropPhoto(page, "Agregar foto", "Usar foto", "recorte");
  await expect(page.getByRole("button", { name: "Cambiar foto" })).toBeVisible();
  await page.getByRole("button", { name: "Crear entrenador" }).click();
  await expect(page.getByRole("heading", { name: "Entrenador creado" })).toBeFocused();

  const coach = await findByDocument(client, "CC", docNumber);
  if (!coach) throw new Error("coach not created");
  withPhotos.push(coach.id);
  expect(await photoObjects(client, coach.id)).toHaveLength(1);

  await page.getByRole("link", { name: "Volver a entrenadores" }).click();
  const row = page.getByRole("listitem").filter({ hasText: `Laura ${surname}` });
  await expectPhotoLoaded(page, row);
  await check(page, "entrenadores");

  await row.getByRole("link", { name: `Editar a Laura ${surname}` }).click();
  await expect(field(page, "Número de documento")).toHaveAttribute("readonly");
  await expect(field(page, "Usuario")).toHaveValue(coach.username);
  await check(page, "editar");
  await field(page, "Primer nombre").fill("Lorena");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page).toHaveURL(new RegExp(`${COACHES}$`));
  const renamed = page.getByRole("listitem").filter({ hasText: `Lorena ${surname}` });
  await expectPhotoLoaded(page, renamed);

  await renamed.getByRole("link", { name: "Editar" }).click();
  await page.getByRole("button", { name: "Quitar foto" }).click();
  await check(page, "quitar");
  await page.getByRole("alertdialog").getByRole("button", { name: "Quitar foto" }).click();
  await expect(page.getByRole("button", { name: "Agregar foto" })).toBeFocused();
  expect(await photoObjects(client, coach.id)).toEqual([]);

  expect((await findByDocument(client, "CC", docNumber))?.username).toBe(coach.username);
  expect((await auditActions(client, coach.id)).sort()).toEqual([
    "coach.created",
    "coach.updated",
    "profile.photo_removed",
    "profile.photo_set",
  ]);
});

test("an athlete changes her own photo in 'Mi cuenta' and only the admin sees it", async ({ page, browser }) => {
  const client = serviceClient();
  const { athlete, admin, coach } = accounts;
  await login(page, athlete, /\/deportista$/);
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta" })).toBeVisible();
  await check(page, "mi-cuenta");

  await cropPhoto(page, "Agregar foto", "Guardar foto", "recorte-deportista");
  await expect(page.getByText("Foto guardada")).toBeVisible();
  await expectPhotoLoaded(page, page.getByRole("region", { name: "Foto de perfil" }));
  const [first] = await photoObjects(client, athlete.id);

  await cropPhoto(page, "Cambiar foto", "Guardar foto", "recorte-cambio");
  await expect.poll(() => photoObjects(client, athlete.id)).toHaveLength(1);
  await expect.poll(async () => (await photoObjects(client, athlete.id))[0]).not.toBe(first);

  const adminPage = await (await browser.newContext()).newPage();
  await login(adminPage, admin, /\/admin$/);
  await adminPage.goto(`/admin/deportistas?q=${athlete.username}`);
  await expectPhotoLoaded(adminPage, adminPage.getByRole("listitem").filter({ hasText: athlete.firstName }));
  await adminPage.goto(`/admin/deportistas/${athlete.id}`);
  await expectPhotoLoaded(adminPage, adminPage.getByRole("region", { name: "Deportista", exact: true }));
  await expect(adminPage.getByRole("button", { name: /foto/ })).toHaveCount(0);
  await adminPage.context().close();

  const coachPage = await (await browser.newContext()).newPage();
  await login(coachPage, coach, /\/entrenador$/);
  for (const path of ["/deportista/mi-cuenta", `/admin/deportistas/${athlete.id}`, `${COACHES}/${coach.id}`]) {
    await coachPage.goto(path);
    await expect(coachPage).toHaveURL(/\/entrenador$/);
  }
  await coachPage.context().close();
});

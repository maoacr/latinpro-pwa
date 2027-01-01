import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { auditActions, findByDocument, letterSuffix, randomDocument } from "./support/athletes";
import {
  type TestAccount,
  cleanup,
  createAccount,
  latestLegalDocumentIds,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";

/*
 * Accounts of the admins and locked accounts (ADR-0007, ADR-0036, L97) against a LOCAL Supabase:
 * an admin creates another one, lets her go while she is signed in, brings her back and corrects
 * her document; and opens the account of an athlete, but not a network. axe (WCAG 2.2 AA) on each
 * screen, and no sideways scroll on a phone, a tablet and a desktop.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const ACCOUNTS = "/admin/configuracion/cuentas";
const LOCKED = "/admin/configuracion/bloqueadas";
const WIDTHS = [320, 390, 834, 1280];
/** Failures that lock a username and a network (lockout-config.ts). */
const USER_MAX = 5;
const IP_MAX = 30;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let admin: TestAccount;
let athlete: TestAccount;
let coach: TestAccount;
const athleteName = `Prueba Atleta${letterSuffix()}`;
const coachName = `Prueba Coach${letterSuffix()}`;
const created = { surname: `Nueva${letterSuffix()}`, document: randomDocument(), corrected: randomDocument() };
const createdName = `Prueba ${created.surname}`;
const network = randomIp();

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  admin = await createAccount(client, { username: `e2eaccadmin${suffix}`, role: "admin" });
  athlete = await createAccount(client, { username: `e2eaccathlete${suffix}`, role: "athlete" });
  coach = await createAccount(client, { username: `e2eacccoach${suffix}`, role: "coach" });
  for (const [{ id }, name] of [[athlete, athleteName], [coach, coachName]] as const) {
    const named = await client.from("profiles").update({ first_surname: name.split(" ")[1] }).eq("id", id);
    if (named.error) throw new Error(`profiles: ${named.error.message}`);
  }
});

test.afterAll(async () => {
  const client = serviceClient();
  for (const document of [created.document, created.corrected]) {
    const account = await findByDocument(client, "CC", document);
    if (!account) continue;
    await client.from("login_attempts").delete().eq("username", account.username);
    await client.auth.admin.deleteUser(account.id);
  }
  await client.from("login_attempts").delete().eq("ip", network);
  await cleanup(client, [admin, athlete, coach].filter(Boolean));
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
  await login(page, admin.username, admin.password);
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectGoodScreen(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
  const size = page.viewportSize();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${width} px`).toBe(0);
  }
  if (size) await page.setViewportSize(size);
}

/** Next.js keeps the visited pages hidden: only the field on screen counts. */
const field = (page: Page, label: string, options?: { exact: boolean }) =>
  page.getByLabel(label, options).filter({ visible: true });

const signInError = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

async function fail(username: string, count: number, ip: string | null = null) {
  const { error } = await serviceClient()
    .from("login_attempts")
    .insert(Array.from({ length: count }, () => ({ username, ip, success: false })));
  if (error) throw new Error(`login_attempts: ${error.message}`);
}

test("an admin creates another one, lets her go, brings her back and corrects her document", async ({ page, browser }) => {
  await loginAsAdmin(page);
  await page.goto("/admin/configuracion");
  await page.getByRole("link", { name: "Ver cuentas de admin" }).click();
  await expect(page).toHaveURL(new RegExp(`${ACCOUNTS}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Cuentas de admin" })).toBeVisible();
  const active = page.getByRole("region", { name: "Cuentas de admin" });
  await expect(active.getByRole("listitem").filter({ hasText: "(tú)" }).getByRole("link")).toHaveText("Mi cuenta");
  await expectGoodScreen(page);

  await page.getByRole("link", { name: "Nueva cuenta de admin" }).click();
  await expect(page).toHaveURL(/\/nueva$/);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Revisa los campos marcados:" })).toBeFocused();
  await expectGoodScreen(page);
  await field(page, "Primer nombre").fill("Prueba");
  await field(page, "Primer apellido").fill(created.surname);
  await field(page, "Número de documento").fill(admin.password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByText("Ya existe una cuenta con este tipo y número de documento.").first()).toBeVisible();
  await field(page, "Número de documento").fill(created.document);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Cuenta de admin creada" })).toBeFocused();
  await expectGoodScreen(page);

  const client = serviceClient();
  const account = await findByDocument(client, "CC", created.document);
  expect(account).toMatchObject({ role: "admin", is_minor: false });
  const { id, username } = account!;
  const consents = await client
    .from("consents")
    .insert((await latestLegalDocumentIds(client)).map((document) => ({ profile_id: id, legal_document_id: document })));
  expect(consents.error).toBeNull();
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const other = await context.newPage();
  await login(other, username, created.document);
  await expect(other).toHaveURL(/\/admin$/);

  // The form does not keep what was written for the one before.
  await page.getByRole("link", { name: "Volver a las cuentas" }).click();
  await page.getByRole("link", { name: "Nueva cuenta de admin" }).click();
  await expect(field(page, "Primer nombre")).toHaveValue("");
  await page.getByRole("link", { name: "Cancelar" }).click();

  await active.getByRole("link", { name: `Ver a ${createdName}` }).click();
  await expect(page.getByRole("region", { name: "Datos y acceso" })).toContainText("Sin bloqueos");
  await expectGoodScreen(page);
  await page.getByRole("link", { name: `Dar de baja a ${createdName}` }).click();
  await expect(page).toHaveURL(/\/baja$/);
  await page.getByRole("button", { name: "Dar de baja" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Motivo: Selecciona un motivo." })).toBeFocused();
  await expectGoodScreen(page);
  await field(page, "Motivo", { exact: true }).selectOption("academy_change");
  await page.getByRole("button", { name: "Dar de baja" }).click();
  await expect(page).toHaveURL(new RegExp(`${ACCOUNTS}$`));
  const left = page.getByRole("region", { name: "Dadas de baja" }).getByRole("listitem").filter({ hasText: createdName });
  await expect(left).toContainText("Motivo: Cambio de academia");
  await expectGoodScreen(page);

  // Out at once, where she was signed in and trying again.
  await other.goto("/admin/deportistas");
  await expect(other).toHaveURL(/\/(sesion-expirada|login)/);
  await login(other, username, created.document);
  await expect(signInError(other)).toBeVisible();
  await expect(other).toHaveURL(/\/login/);

  await left.getByRole("link", { name: `Ver a ${createdName}` }).click();
  await page.getByRole("link", { name: `Reactivar a ${createdName}` }).click();
  await expect(page.getByRole("region", { name: "Estado actual" })).toContainText("Cambio de academia");
  await expectGoodScreen(page);
  await page.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByRole("link", { name: `Dar de baja a ${createdName}` })).toBeVisible();

  await page.getByRole("link", { name: `Corregir documento de ${createdName}` }).click();
  await field(page, "Número de documento").fill(created.corrected);
  await page.getByRole("button", { name: "Corregir documento" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("heading", { name: "Documento corregido" })).toBeFocused();
  await login(other, username, created.corrected);
  await expect(other).toHaveURL(/\/admin$/);
  await context.close();
  expect(await auditActions(client, id)).toEqual(["admin.created", "admin.retired", "admin.reactivated", "admin.document_corrected"]);
});

test("her own account opens Mi cuenta, and an unknown one is not found", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(`${ACCOUNTS}/${admin.id}/baja`);
  await expect(page).toHaveURL(/\/admin\/mi-cuenta$/);
  await page.goto(`${ACCOUNTS}/${coach.id}`);
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});

test("the admin opens the account of an athlete from her profile, and she signs in", async ({ page, browser }) => {
  await fail(athlete.username, USER_MAX);
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const home = await context.newPage();
  await login(home, athlete.username, athlete.password);
  await expect(signInError(home)).toContainText(/minuto/);

  await loginAsAdmin(page);
  await expect(page.getByRole("region", { name: "Avisos" })).toContainText(/bloqueada/);
  await page.goto(`/admin/deportistas/${athlete.id}`);
  const note = page.getByRole("region", { name: "Bloqueo de ingreso" });
  await expect(note).toContainText(/Cuenta bloqueada hasta las \d\d:\d\d/);
  await expectGoodScreen(page);
  await note.getByRole("button", { name: `Desbloquear la cuenta de ${athleteName}` }).click();
  const dialog = page.getByRole("alertdialog", { name: `¿Desbloquear la cuenta de ${athleteName}?` });
  await expectGoodScreen(page);
  await dialog.getByRole("button", { name: "Desbloquear" }).click();
  await expect(page.getByText("Cuenta desbloqueada")).toBeVisible();
  await expect(note).toHaveCount(0);

  await login(home, athlete.username, athlete.password);
  await expect(home).toHaveURL(/\/deportista/);
  await context.close();
  expect(await auditActions(serviceClient(), athlete.id)).toContain("athlete.unlocked");
});

test("a locked network is explained and stays locked, also for who is opened", async ({ page, browser }) => {
  await fail(coach.username, USER_MAX, network);
  await fail("e2enadie", IP_MAX - USER_MAX, network);
  await loginAsAdmin(page);
  await page.goto(`/admin/entrenadores/${coach.id}`);
  await expect(page.getByRole("region", { name: "Bloqueo de ingreso" })).toContainText("La red desde donde intentó ingresar está bloqueada");
  await expectGoodScreen(page);

  await page.goto("/admin/configuracion");
  await page.getByRole("link", { name: "Ver cuentas bloqueadas" }).click();
  await expect(page).toHaveURL(new RegExp(`${LOCKED}$`));
  await expect(page.getByRole("region", { name: "Redes bloqueadas" })).toContainText(/red(es)? bloqueadas? hasta las/);
  const row = page.getByRole("region", { name: "Cuentas bloqueadas" }).getByRole("listitem").filter({ hasText: coachName });
  await expect(row).toContainText("Entrenador · 5 intentos fallidos");
  await expectGoodScreen(page);
  await row.getByRole("button", { name: `Desbloquear la cuenta de ${coachName}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Desbloquear" }).click();
  await expect(row).toHaveCount(0);

  const same = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": network } });
  const samePage = await same.newPage();
  await login(samePage, coach.username, coach.password);
  await expect(signInError(samePage)).toContainText(/minuto/);
  await same.close();
  const another = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const anotherPage = await another.newPage();
  await login(anotherPage, coach.username, coach.password);
  await expect(anotherPage).toHaveURL(/\/entrenador$/);
  await another.close();
});

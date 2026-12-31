import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { auditActions, randomDocument } from "./support/athletes";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";

/*
 * "Corregir documento" (ADR-0007, L86) against a LOCAL Supabase: with a new number the old
 * password stops working, her open session ends and a locked account opens; from RC to TI with
 * the same number nothing changes for her. axe (WCAG 2.2 AA) on each screen.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const NAME = "Prueba Atleta";
/** Failed attempts that lock a username (lockout-config.ts). */
const MAX_ATTEMPTS = 5;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

type Person = "admin" | "typo" | "child" | "coach";
let accounts: Record<Person, TestAccount>;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  const account = (person: Person, role: TestAccount["role"]) =>
    createAccount(client, { username: `e2edoc${person}${suffix}`, role });
  accounts = {
    admin: await account("admin", "admin"),
    typo: await account("typo", "athlete"),
    child: await account("child", "athlete"),
    coach: await account("coach", "coach"),
  };
  const child = await client.from("profiles").update({ doc_type: "RC" }).eq("id", accounts.child.id);
  if (child.error) throw new Error(`profiles: ${child.error.message}`);
});

test.afterAll(async () => {
  if (accounts) await cleanup(serviceClient(), Object.values(accounts));
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, { username }: TestAccount, password: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function loginAsAdmin(page: Page) {
  await login(page, accounts.admin, accounts.admin.password);
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const send = (page: Page) => page.getByRole("button", { name: "Corregir documento" }).click();
const signInError = (page: Page) => page.getByRole("alert").filter({ hasText: /\S/ });

test("a mistyped number: the new one is the password, also for a locked account", async ({ page, browser }) => {
  const { typo } = accounts;
  const right = randomDocument();
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const open = await context.newPage();
  await login(open, typo, typo.password);
  await expect(open).toHaveURL(/\/deportista/);

  // At home they try with her real number until the account locks.
  const home = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const homePage = await home.newPage();
  const locked = await serviceClient()
    .from("login_attempts")
    .insert(Array.from({ length: MAX_ATTEMPTS }, () => ({ username: typo.username, success: false })));
  if (locked.error) throw new Error(`login_attempts: ${locked.error.message}`);
  await login(homePage, typo, right);
  await expect(signInError(homePage)).toContainText(/minuto/);

  await loginAsAdmin(page);
  await page.goto(`/admin/deportistas/${typo.id}`);
  await page.getByRole("link", { name: "Corregir documento" }).click();
  await expect(page).toHaveURL(/\/documento$/);
  await expect(page.getByRole("region", { name: "Documento", exact: true })).toContainText(typo.password);
  await expectNoAxeViolations(page);

  await send(page);
  await expect(page.getByRole("alert").filter({ hasText: "Es el mismo documento" })).toBeFocused();
  await page.getByLabel("Número de documento").fill(accounts.coach.password);
  await send(page);
  const dialog = page.getByRole("alertdialog", { name: `¿Corregir el documento de ${NAME}?` });
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ya existe una cuenta" })).toBeFocused();
  await expectNoAxeViolations(page);

  await page.getByLabel("Número de documento").fill(right);
  await send(page);
  await expect(dialog).toContainText("Su contraseña pasa a ser el número nuevo");
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("heading", { name: "Documento corregido" })).toBeFocused();
  await expect(page.getByRole("region", { name: "Credenciales de acceso" })).toContainText(typo.username);
  await expectNoAxeViolations(page);
  await page.getByRole("link", { name: "Volver al perfil" }).click();
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText(right);

  // Opened again, the form starts from the new document, not from the card of before.
  await page.getByRole("link", { name: "Corregir documento" }).click();
  await expect(page.getByRole("textbox", { name: "Número de documento" })).toHaveValue(right);
  await expect(page.getByRole("heading", { name: "Documento corregido" })).toHaveCount(0);

  // The session that was open ends, and only the new number opens another.
  await open.goto("/deportista");
  await expect(open).toHaveURL(/\/(sesion-expirada|login)/);
  await login(open, typo, typo.password);
  await expect(signInError(open)).toBeVisible();
  await expect(open).toHaveURL(/\/login/);
  await login(homePage, typo, right);
  await expect(homePage).toHaveURL(/\/deportista/);
  await context.close();
  await home.close();
  // The first one is createAccount(), which fills in her personal data (L89).
  expect(await auditActions(serviceClient(), typo.id)).toEqual(["personal_data.updated", "athlete.document_corrected"]);
});

test("from RC to TI with the same number she stays signed in", async ({ page, browser }) => {
  const { child } = accounts;
  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const open = await context.newPage();
  await login(open, child, child.password);
  await expect(open).toHaveURL(/\/deportista/);

  await loginAsAdmin(page);
  await page.goto(`/admin/deportistas/${child.id}/documento`);
  await page.getByLabel("Tipo de documento").selectOption("TI");
  await send(page);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("El número es el mismo");
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(page.getByRole("button", { name: "Corregir documento" })).toBeFocused();
  await send(page);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/deportistas/${child.id}$`));
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText(
    `Tarjeta de identidad · ${child.password}`,
  );

  await open.goto("/deportista/mi-cuenta");
  await expect(open).toHaveURL(/\/deportista\/mi-cuenta$/);
  await context.close();
});

test("a coach's document, without RC", async ({ page, browser }) => {
  const { coach } = accounts;
  const right = randomDocument();
  await loginAsAdmin(page);
  await page.goto(`/admin/entrenadores/${coach.id}`);
  await page.getByRole("link", { name: /^Corregir documento/ }).click();
  await expect(page).toHaveURL(/\/documento$/);
  // By role: Next keeps the previous screen in the page, hidden, with its own read-only field.
  await expect(page.getByRole("combobox", { name: "Tipo de documento" }).getByRole("option")).toHaveCount(2);
  await page.getByRole("textbox", { name: "Número de documento" }).fill(right);
  await expectNoAxeViolations(page);
  await send(page);
  await page.getByRole("alertdialog").getByRole("button", { name: "Confirmar" }).click();
  await expect(page.getByRole("heading", { name: "Documento corregido" })).toBeFocused();

  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const coachPage = await context.newPage();
  await login(coachPage, coach, right);
  await expect(coachPage).toHaveURL(/\/entrenador$/);
  await context.close();
  expect(await auditActions(serviceClient(), coach.id)).toEqual(["coach.document_corrected"]);
});

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { enrollAthlete } from "./support/athletes";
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
 * Admin groups and schedules against a LOCAL Supabase: create, edit and delete a group,
 * the day view, role protection and axe (WCAG 2.2 AA). Skipped when the local env is not
 * set (see support/local-supabase.ts). Set E2E_SCREENSHOT_DIR to save the implementation
 * screenshots.
 *
 * Every group belongs to the coach of this run and is deleted in afterAll. The groups use
 * Sunday and Saturday so other data on the local stack does not get in the way.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/horarios";
const NEW = "/admin/horarios/nuevo";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "athlete", TestAccount>;
let suffix: string;

test.beforeAll(async () => {
  const client = serviceClient();
  suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2egrpadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2egrpcoach${suffix}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2egrpathlete${suffix}`, role: "athlete" }),
  };
  await enrollAthlete(client, accounts.athlete.id, { modality: "competitive", level: 5 });
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().eq("coach_id", accounts.coach.id);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await cleanup(client, Object.values(accounts));
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, account: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function loginAsAdmin(page: Page) {
  await login(page, accounts.admin);
  await expect(page).toHaveURL(/\/admin$/);
}

// Next keeps the route it leaves in the DOM, hidden: always look in the visible form.
const form = (page: Page) => page.locator("form:visible");
const field = (page: Page, label: string) => form(page).getByLabel(label, { exact: true });

async function setDay(page: Page, day: string, startsAt: string, endsAt: string) {
  await form(page).getByRole("button", { name: day }).click();
  const slot = form(page).getByRole("group", { name: day });
  await slot.getByLabel("Hora de inicio").fill(startsAt);
  await slot.getByLabel("Hora de fin").fill(endsAt);
}

async function fillGroup(page: Page, name: string) {
  await field(page, "Nombre del grupo").fill(name);
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await field(page, "Modalidad").selectOption("competitive");
  await field(page, "Nivel").selectOption("5");
  await field(page, "Entrenador").selectOption(accounts.coach.id);
}

async function expectNoAxeViolations(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-group-impl-${name}.png`, fullPage: true });
}

const row = (page: Page, name: string) => page.locator("li:visible").filter({ hasText: name });

test("admin creates, edits and deletes a group", async ({ page }) => {
  await loginAsAdmin(page);
  await page.getByRole("link", { name: "Horarios", exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Grupos y horarios" })).toBeVisible();
  await expectNoAxeViolations(page);

  // Create
  const name = `Grupo E2E ${suffix}`;
  await page.getByRole("link", { name: "Nuevo grupo" }).click();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await fillGroup(page, name);
  await setDay(page, "Sábado", "09:00", "11:00");
  await screenshot(page, "nuevo");
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Guardar grupo" }).click();

  await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=6$`));
  await expect(row(page, name)).toContainText("09:00");
  await expect(row(page, name)).toContainText("Nivel 5 · Prueba Coach · Hasta las 11:00");
  await screenshot(page, "dia");
  await expectNoAxeViolations(page);

  // Edit: move it to Sunday
  await page.getByRole("link", { name: `Editar ${name}` }).click();
  await expect(field(page, "Nombre del grupo")).toHaveValue(name);
  await form(page).getByRole("button", { name: "Sábado" }).click();
  await setDay(page, "Domingo", "10:00", "12:00");
  await page.getByRole("button", { name: "Guardar grupo" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=7$`));
  await expect(row(page, name)).toContainText("Hasta las 12:00");
  await page.getByRole("link", { name: "Sábado" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=6$`));
  await expect(row(page, name)).toHaveCount(0);

  // Delete, with the athletes who lose the class
  await page.getByRole("link", { name: "Domingo" }).click();
  await page.getByRole("link", { name: `Editar ${name}` }).click();
  await page.getByRole("button", { name: "Borrar grupo" }).click();
  const dialog = page.getByRole("alertdialog", { name: `¿Borrar el grupo ${name}?` });
  await expect(dialog).toContainText(/Hay \d+ deportistas? en este grupo\./);
  await screenshot(page, "borrar");
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Borrar grupo" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));

  const { count } = await serviceClient()
    .from("groups")
    .select("id", { count: "exact", head: true })
    .eq("name", name);
  expect(count).toBe(0);
});

test("the form lists what is missing and stays on the page", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await page.getByRole("button", { name: "Guardar grupo" }).click();
  await expect(page.getByRole("link", { name: "Días: Elige al menos un día." })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await screenshot(page, "errores");
  await expectNoAxeViolations(page);
});

test("an unknown group shows the designed 404", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(`${LIST}/00000000-0000-4000-8000-000000000999`);
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});

test("a coach cannot reach the group screens", async ({ page }) => {
  await login(page, accounts.coach);
  await expect(page).toHaveURL(/\/entrenador$/);
  for (const path of [LIST, NEW]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/entrenador$/);
  }
});

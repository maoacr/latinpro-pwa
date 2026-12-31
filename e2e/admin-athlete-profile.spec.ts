import AxeBuilder from "@axe-core/playwright";
import { type Browser, type Page, expect, test } from "@playwright/test";

import {
  auditActions,
  backdateEnrollment,
  bogotaDate,
  enrollAthlete,
  letterSuffix,
  reactivate,
  readLevelHistory,
  readProfile,
  scheduleLevel,
  spanishDate,
} from "./support/athletes";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { type TestPackage, bogotaMonth, cop, createPackage, deletePackages, setPlan, spanishMonth } from "./support/plans";

/*
 * Admin athlete profile (S8) against a LOCAL Supabase: list row -> profile, edit
 * names, add the second modality, change level, Inactiva -> login rejected,
 * Reactivar -> login works, Retirar with the typed confirmation, role protection,
 * unknown ids and axe (WCAG 2.2 AA) at 390 and 1440. S10: each status reason, "Otro"
 * with its text, and "Aplica desde" past (current) and future ("Programado", current
 * level kept). S11: "Aplica desde" before the registration date is rejected, and a
 * "Programado" entry is cancelled with its confirmation. The package she chose reads in
 * "Plan y nivel" (ADR-0013). Skipped when the local env is
 * not set (see support/local-supabase.ts). Set E2E_SCREENSHOT_DIR to save the
 * implementation screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/deportistas";
const INACTIVE_MESSAGE = "Tu cuenta no está activa. Escríbenos por WhatsApp.";
// Athletes created by the admin may still have the first-login steps (S9).
const ATHLETE_SIGNED_IN = /\/(deportista|bienvenida(\/.*)?)$/;

/** The "Grupo" row under each level (ADR-0037 L59). */
const NO_GROUP = /Grupo\s*Sin grupo/;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");
test.describe.configure({ mode: "default" });

type Key = "admin" | "coach" | "edit" | "plan" | "status" | "retire" | "inactive" | "reasons" | "schedule";
let accounts: Record<Key, TestAccount>;
let packages: TestPackage[] = [];

test.beforeAll(async () => {
  const client = serviceClient();
  const own = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eprofadmin${own}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eprofcoach${own}`, role: "coach" }),
    edit: await createAccount(client, { username: `e2eprofedit${own}`, role: "athlete" }),
    plan: await createAccount(client, { username: `e2eprofplan${own}`, role: "athlete" }),
    status: await createAccount(client, { username: `e2eprofstatus${own}`, role: "athlete" }),
    retire: await createAccount(client, { username: `e2eprofretire${own}`, role: "athlete" }),
    reasons: await createAccount(client, { username: `e2eprofreasons${own}`, role: "athlete" }),
    schedule: await createAccount(client, { username: `e2eprofschedule${own}`, role: "athlete" }),
    inactive: await createAccount(client, {
      username: `e2eprofinactive${own}`,
      role: "athlete",
      status: "inactive",
    }),
  };
  await enrollAthlete(client, accounts.plan.id, { modality: "competitive", level: 2 });
  await enrollAthlete(client, accounts.edit.id, { modality: "competitive", level: 2 });
  await enrollAthlete(client, accounts.schedule.id, { modality: "competitive", level: 2 });
  // Enrolled long ago, so a backdated change after that date becomes current (S10).
  await backdateEnrollment(client, accounts.plan.id, "2019-01-01");
  // The package of this month and a change for the next one, also for the axe checks.
  const [current, next] = (packages = [
    await createPackage(client, { modality: "competitive", level: 2, priceCop: 180000 }),
    await createPackage(client, { modality: "competitive", level: 2, priceCop: 240000 }),
  ]);
  await setPlan(client, accounts.plan.id, { packageId: current.id, personalizedQty: 0, effectiveMonth: bogotaMonth() });
  await setPlan(client, accounts.plan.id, { packageId: next.id, personalizedQty: 2, effectiveMonth: bogotaMonth(1) });
  // A "Programado" entry for the axe checks of the cancel confirmation (S11).
  await scheduleLevel(client, accounts.plan.id, { level: 5, effectiveFrom: bogotaDate(60), adminId: accounts.admin.id });
});

test.afterAll(async () => {
  if (!accounts) return;
  await cleanup(serviceClient(), Object.values(accounts));
  await deletePackages(serviceClient(), packages);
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
  await login(page, accounts.admin.username, accounts.admin.password);
  await expect(page).toHaveURL(/\/admin$/);
}

/** Signs the athlete in from a fresh browser context; returns its page. */
async function athleteSession(browser: Browser, account: TestAccount) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await login(page, account.username, account.password);
  return { page, close: () => context.close() };
}

const profilePath = (account: TestAccount) => `${LIST}/${account.id}`;
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const main = (page: Page) => page.getByRole("main");
const chips = (page: Page) => page.getByRole("list", { name: "Estado y plan" });

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual(
    [],
  );
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-prof-impl-${name}.png`, fullPage: true });
}

test("a list row opens the athlete profile with only the tabs that have a screen", async ({
  page,
}) => {
  await loginAsAdmin(page);
  await page.goto(`${LIST}?q=${accounts.edit.username}`);
  const list = page.getByRole("region", { name: "Lista de deportistas" });
  await list.getByRole("link", { name: /Prueba Atleta/ }).click();
  await expect(page).toHaveURL(new RegExp(`${profilePath(accounts.edit)}$`));
  await expect(main(page).getByRole("heading", { name: "Perfil" })).toBeVisible();

  const tabs = page.getByRole("navigation", { name: "Secciones del perfil" });
  await expect(tabs.getByRole("link")).toHaveText([
    "Datos",
    "Salud",
    "Plan y nivel",
    "Pagos",
    "Asistencia",
    "Personalizados",
    "Documentos",
    "Términos",
  ]);
  await expect(chips(page).getByRole("listitem")).toHaveText(["Activa", "Nivel 2", "Gimnasia artística", "Fotos: sin permiso"]);
  const datos = page.getByRole("region", { name: "Datos", exact: true });
  await expect(datos).toContainText(`Cédula de ciudadanía · ${accounts.edit.password}`);
  await expect(datos).toContainText(accounts.edit.username);
  // Username and document are read-only: no field to edit them.
  await expect(field(page, "Usuario")).toHaveCount(0);
  await expect(field(page, "Número de documento")).toHaveCount(0);
});

test("the admin edits the names and 'Es adulta'", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(profilePath(accounts.edit));
  const name = `Editada${letterSuffix()}`;

  await field(page, "Primer nombre").fill("");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(field(page, "Primer nombre")).toHaveAccessibleDescription("Escribe el primer nombre.");

  await field(page, "Primer nombre").fill(name);
  await field(page, "Segundo apellido").fill("Peña");
  // Test accounts are adults (is_minor false): unchecking marks her as a minor.
  await expect(field(page, "Es adulta")).toHaveAttribute("aria-checked", "true");
  await field(page, "Es adulta").click();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Datos guardados")).toBeVisible();
  await expect(page.getByRole("region", { name: "Deportista" })).toContainText(`${name} Atleta`);

  const stored = await readProfile(serviceClient(), accounts.edit.id);
  expect(stored).toMatchObject({ first_name: name, is_minor: true });
  expect(await auditActions(serviceClient(), accounts.edit.id)).toContain("athlete.updated");
});

test("the admin adds the second modality and changes the level", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(`${profilePath(accounts.plan)}?tab=plan`);
  const plan = page.getByRole("region", { name: "Plan y nivel" });
  await expect(plan.getByRole("listitem")).toHaveText([/Nivel 2 · Gimnasia artística/, NO_GROUP]);

  const add = page.getByRole("form", { name: "Agregar modalidad" });
  await add.getByLabel("Disciplina", { exact: true }).selectOption({ label: "Gimnasia artística" });
  await add.getByLabel("Modalidad", { exact: true }).selectOption("recreational");
  await add.getByRole("button", { name: "Agregar modalidad" }).click();
  await expect(page.getByText("Modalidad agregada")).toBeVisible();
  await expect(plan.getByRole("listitem")).toHaveText([
    /Nivel 2 · Gimnasia artística/,
    NO_GROUP,
    /Recreativo · Gimnasia artística/,
    NO_GROUP,
  ]);

  // One enrollment per discipline + modality.
  await add.getByLabel("Disciplina", { exact: true }).selectOption({ label: "Gimnasia artística" });
  await add.getByLabel("Modalidad", { exact: true }).selectOption("recreational");
  await add.getByRole("button", { name: "Agregar modalidad" }).click();
  await expect(add.getByLabel("Modalidad", { exact: true })).toHaveAccessibleDescription(
    "La deportista ya tiene esta modalidad en esta disciplina.",
  );

  await page.getByRole("link", { name: "Cambiar Nivel 2 · Gimnasia artística" }).click();
  await expect(main(page).getByRole("heading", { name: "Cambiar nivel" })).toBeVisible();
  await expect(main(page).getByText("Prueba Atleta · Gimnasia artística", { exact: true })).toBeVisible();
  await expect(field(page, "Nivel actual")).toHaveValue("Nivel 2");
  await field(page, "Nuevo nivel").selectOption("4");
  // "Aplica desde" is required.
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(field(page, "Aplica desde")).toHaveAccessibleDescription("Elige desde qué fecha aplica el cambio.");
  // A past date (backdating) becomes the current level.
  await field(page, "Aplica desde").fill("2020-01-15");
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page).toHaveURL(new RegExp(`${profilePath(accounts.plan)}\\?tab=plan$`));
  await expect(page.getByText("Cambio guardado")).toBeVisible();
  await expect(plan.getByRole("listitem")).toHaveText([
    /Nivel 4 · Gimnasia artística/,
    NO_GROUP,
    /Recreativo · Gimnasia artística/,
    NO_GROUP,
  ]);
  const history = page.getByRole("region", { name: "Historial de nivel" });
  await expect(history.getByRole("listitem").filter({ hasText: "15 de enero de 2020" })).toHaveText(
    "Nivel 4 · Gimnasia artísticaCompetitivo · Desde 15 de enero de 2020 · Prueba Admin",
  );

  const stored = await readProfile(serviceClient(), accounts.plan.id);
  expect(stored.enrollments.map(({ modality, level }) => ({ modality, level }))).toEqual(
    expect.arrayContaining([
      { modality: "competitive", level: 4 },
      { modality: "recreational", level: null },
    ]),
  );
  const actions = await auditActions(serviceClient(), accounts.plan.id);
  expect(actions).toEqual(expect.arrayContaining(["athlete.enrollment_added", "athlete.enrollment_changed"]));
});

test("the admin reads the package she chose and her change, without changing it (ADR-0013)", async ({ page }) => {
  const [current, next] = packages;
  await loginAsAdmin(page);
  await page.goto(`${profilePath(accounts.plan)}?tab=plan`);
  const card = page.getByRole("region", { name: "Paquete", exact: true });
  const rows = card.getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText(`Este mes${current.name}Nivel 2 · Gimnasia artística`);
  await expect(rows.nth(1)).toHaveText(`Valor mensual${cop(current.priceCop)}`);
  await expect(rows.nth(2)).toContainText(`Cambio programadoAplica desde el 1 de ${spanishMonth(bogotaMonth(1))}${next.name}`);
  await expect(rows.nth(2)).toContainText("2 clases personalizadas");
  await expect(card.getByRole("button")).toHaveCount(0);
  await expect(card.getByRole("link")).toHaveCount(0);

  await page.goto(`${profilePath(accounts.schedule)}?tab=plan`);
  await expect(rows).toHaveText(["Este mesSin elegirTodavía no ha elegido paquete"]);
});

test("a future 'Aplica desde' is Programado and keeps the current level (S10)", async ({ page }) => {
  const future = bogotaDate(30);
  await loginAsAdmin(page);
  const [enrollment] = (await readProfile(serviceClient(), accounts.edit.id)).enrollments;
  await page.goto(`${profilePath(accounts.edit)}/nivel?inscripcion=${enrollment.id}`);
  await expect(field(page, "Nivel actual")).toHaveValue("Nivel 2");
  await field(page, "Nuevo nivel").selectOption("5");
  await field(page, "Aplica desde").fill(future);
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page.getByText("Cambio guardado")).toBeVisible();

  const plan = page.getByRole("region", { name: "Plan y nivel" });
  await expect(plan.getByRole("listitem")).toHaveText([/Nivel 2 · Gimnasia artística/, NO_GROUP]);
  const history = page.getByRole("region", { name: "Historial de nivel" });
  await expect(history.getByRole("listitem").first()).toContainText("Nivel 5 · Gimnasia artística");
  await expect(history.getByRole("listitem").first()).toContainText("Programado");
  await expect(history.getByRole("listitem").nth(1)).toContainText("Nivel 2 · Gimnasia artística");
  await expect(history.getByRole("listitem").nth(1)).not.toContainText("Programado");

  const stored = await readProfile(serviceClient(), accounts.edit.id);
  expect(stored.enrollments.map(({ level }) => level)).toEqual([2]);
  const entries = await readLevelHistory(serviceClient(), accounts.edit.id);
  expect(entries.map(({ level, effective_from }) => ({ level, effective_from }))).toEqual([
    { level: 2, effective_from: bogotaDate(0) },
    { level: 5, effective_from: future },
  ]);
});

test("'Aplica desde' cannot be earlier than the registration date (S11)", async ({ page }) => {
  const athlete = accounts.schedule;
  await loginAsAdmin(page);
  const [enrollment] = (await readProfile(serviceClient(), athlete.id)).enrollments;
  await page.goto(`${profilePath(athlete)}/nivel?inscripcion=${enrollment.id}`);
  await field(page, "Nuevo nivel").selectOption("3");
  await field(page, "Aplica desde").fill(bogotaDate(-1));
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(field(page, "Aplica desde")).toHaveAccessibleDescription(
    `La fecha no puede ser anterior al alta de la deportista: ${spanishDate(bogotaDate(0))}.`,
  );
  await expect(page).toHaveURL(/\/nivel\?/);
  const entries = await readLevelHistory(serviceClient(), athlete.id);
  expect(entries.map(({ level, effective_from }) => ({ level, effective_from }))).toEqual([
    { level: 2, effective_from: bogotaDate(0) },
  ]);
});

test("the admin cancels a 'Programado' change after confirming it (S11)", async ({ page }) => {
  const athlete = accounts.schedule;
  const future = bogotaDate(20);
  await loginAsAdmin(page);
  const [enrollment] = (await readProfile(serviceClient(), athlete.id)).enrollments;
  await page.goto(`${profilePath(athlete)}/nivel?inscripcion=${enrollment.id}`);
  await field(page, "Nuevo nivel").selectOption("4");
  await field(page, "Aplica desde").fill(future);
  await page.getByRole("button", { name: "Guardar cambio" }).click();
  await expect(page.getByText("Cambio guardado")).toBeVisible();

  const history = page.getByRole("region", { name: "Historial de nivel" });
  await expect(history.getByRole("listitem").first()).toContainText("Programado");
  // Past and current entries cannot be cancelled: only the scheduled one has the action.
  await expect(history.getByRole("button", { name: /^Cancelar cambio/ })).toHaveCount(1);
  const trigger = history.getByRole("button", {
    name: `Cancelar cambio Nivel 4 · Gimnasia artística desde ${spanishDate(future)}`,
  });

  // "Volver" keeps the change.
  await trigger.click();
  let dialog = page.getByRole("alertdialog", { name: "¿Cancelar el cambio programado?" });
  await expect(dialog).toContainText(
    `El cambio a Nivel 4 · Gimnasia artística desde el ${spanishDate(future)} se elimina del historial.`,
  );
  await dialog.getByRole("button", { name: "Volver" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await readLevelHistory(serviceClient(), athlete.id)).toHaveLength(2);

  await trigger.click();
  dialog = page.getByRole("alertdialog", { name: "¿Cancelar el cambio programado?" });
  await dialog.getByRole("button", { name: "Cancelar cambio" }).click();
  await expect(page.getByText("Cambio programado cancelado")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect(history.getByRole("listitem")).toHaveCount(1);
  await expect(history).not.toContainText("Programado");
  await expect(page.getByRole("region", { name: "Plan y nivel" }).getByRole("listitem")).toHaveText([
    /Nivel 2 · Gimnasia artística/,
    NO_GROUP,
  ]);

  const entries = await readLevelHistory(serviceClient(), athlete.id);
  expect(entries.map(({ level, effective_from }) => ({ level, effective_from }))).toEqual([
    { level: 2, effective_from: bogotaDate(0) },
  ]);
  expect(await auditActions(serviceClient(), athlete.id)).toContain("level.scheduled_cancelled");
});

test("each listed reason passes the athlete to Inactiva and reads back (S10)", async ({ page }) => {
  const athlete = accounts.reasons;
  await loginAsAdmin(page);
  for (const [kind, label] of [
    ["injury", "Lesión"],
    ["city_change", "Cambio de ciudad"],
    ["economic", "Motivos económicos"],
    ["academy_change", "Cambio de academia"],
  ] as const) {
    await page.goto(`${profilePath(athlete)}/inactivar`);
    await field(page, "Motivo").selectOption({ label });
    await expect(field(page, "¿Cuál es el motivo?")).toHaveCount(0);
    await page.getByRole("button", { name: "Pasar a Inactiva" }).click();
    await expect(page).toHaveURL(new RegExp(`${profilePath(athlete)}$`));
    await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText(label);
    expect(await readProfile(serviceClient(), athlete.id)).toMatchObject({
      status: "inactive",
      status_reason_kind: kind,
      status_reason: null,
    });
    await reactivate(serviceClient(), athlete.id);
  }
});

test("Inactiva rejects the athlete's login and Reactivar lets her in again", async ({
  page,
  browser,
}) => {
  const athlete = accounts.status;
  const before = await athleteSession(browser, athlete);
  await expect(before.page).toHaveURL(ATHLETE_SIGNED_IN);

  await loginAsAdmin(page);
  await page.goto(profilePath(athlete));
  await page.getByRole("link", { name: "Inactivar a la deportista" }).click();
  await expect(main(page).getByRole("heading", { name: "Pasar a Inactiva", level: 2 })).toBeVisible();
  await page.getByRole("button", { name: "Pasar a Inactiva" }).click();
  await expect(field(page, "Motivo")).toHaveAccessibleDescription("Selecciona un motivo.");
  await field(page, "Motivo").selectOption({ label: "Lesión" });
  await page.getByRole("button", { name: "Pasar a Inactiva" }).click();
  await expect(page).toHaveURL(new RegExp(`${profilePath(athlete)}$`));
  await expect(page.getByText("La deportista quedó Inactiva")).toBeVisible();
  await expect(chips(page).getByRole("listitem").first()).toHaveText("Inactiva");
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText("Lesión");
  expect(await readProfile(serviceClient(), athlete.id)).toMatchObject({
    status: "inactive",
    status_reason_kind: "injury",
    status_reason: null,
  });

  // Her open session ends on the next request, and a new login is rejected.
  await before.page.reload();
  await expect(before.page).toHaveURL(/\/login$/);
  await before.close();
  const rejected = await athleteSession(browser, athlete);
  await expect(rejected.page.locator("form").getByRole("alert")).toHaveText(INACTIVE_MESSAGE);
  await expect(rejected.page).toHaveURL(/\/login$/);
  await rejected.close();

  await page.getByRole("link", { name: "Reactivar a la deportista" }).click();
  await expect(main(page).getByRole("heading", { name: "Reactivar a Prueba Atleta" })).toBeVisible();
  const reactivate = page.getByRole("form", { name: "Reactivar deportista" });
  await expect(reactivate).toContainText("Se restablece el acceso. Sus pagos y documentos siguen igual.");
  await expect(reactivate).toContainText("Lesión");
  await page.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByText("La deportista quedó Activa")).toBeVisible();
  await expect(chips(page).getByRole("listitem").first()).toHaveText("Activa");
  expect(await readProfile(serviceClient(), athlete.id)).toMatchObject({
    status: "active",
    status_reason_kind: null,
    status_reason: null,
  });

  const after = await athleteSession(browser, athlete);
  await expect(after.page).toHaveURL(ATHLETE_SIGNED_IN);
  await after.close();

  const actions = await auditActions(serviceClient(), athlete.id);
  expect(actions).toEqual(expect.arrayContaining(["athlete.inactivated", "athlete.reactivated"]));
});

test("Retirar needs the reason ('Otro' with its text) and the typed RETIRAR confirmation", async ({
  page,
  browser,
}) => {
  const athlete = accounts.retire;
  await loginAsAdmin(page);
  await page.goto(profilePath(athlete));
  await page.getByRole("link", { name: "Retirar a la deportista" }).click();
  await expect(main(page).getByRole("heading", { name: "Retirar a Prueba Atleta" })).toBeVisible();
  await expect(page.getByRole("form", { name: "Retirar deportista" })).toContainText(
    "Sus documentos se eliminan de inmediato",
  );

  await field(page, "Motivo").selectOption({ label: "Otro" });
  await field(page, "Escribe RETIRAR para confirmar").fill("retirar");
  await page.getByRole("button", { name: "Retirar deportista" }).click();
  await expect(field(page, "¿Cuál es el motivo?")).toHaveAccessibleDescription("Escribe el motivo.");
  await expect(field(page, "Escribe RETIRAR para confirmar")).toHaveAccessibleDescription(
    "Escribe RETIRAR para confirmar.",
  );
  await field(page, "¿Cuál es el motivo?").fill("Viaje largo al exterior");
  expect((await readProfile(serviceClient(), athlete.id)).status).toBe("active");

  await field(page, "Escribe RETIRAR para confirmar").fill("RETIRAR");
  await page.getByRole("button", { name: "Retirar deportista" }).click();
  await expect(page).toHaveURL(new RegExp(`${profilePath(athlete)}$`));
  await expect(page.getByText("La deportista quedó Retirada")).toBeVisible();
  await expect(chips(page).getByRole("listitem").first()).toHaveText("Retirada");
  expect(await readProfile(serviceClient(), athlete.id)).toMatchObject({
    status: "retired",
    status_reason_kind: "other",
    status_reason: "Viaje largo al exterior",
  });
  await expect(page.getByRole("region", { name: "Datos", exact: true })).toContainText("Viaje largo al exterior");
  expect(await auditActions(serviceClient(), athlete.id)).toContain("athlete.retired");

  // The reactivation screen of a retired athlete does not promise her documents.
  await page.getByRole("link", { name: "Reactivar a la deportista" }).click();
  // Earlier screens stay in the DOM hidden (client navigation): scope to the form.
  const reactivate = page.getByRole("form", { name: "Reactivar deportista" });
  await expect(reactivate).toContainText("Se restablece el acceso. Sus pagos siguen igual.");
  await expect(reactivate).not.toContainText("documentos");

  const rejected = await athleteSession(browser, athlete);
  await expect(rejected.page.locator("form").getByRole("alert")).toHaveText(INACTIVE_MESSAGE);
  await rejected.close();
});

test("an unknown athlete shows the designed 404", async ({ page }) => {
  await loginAsAdmin(page);
  for (const id of ["00000000-0000-4000-8000-000000000000", "no-existe", accounts.coach.id]) {
    await page.goto(`${LIST}/${id}`);
    await expect(main(page).getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    await expect(main(page)).toContainText("La dirección no existe o ya no está disponible.");
  }
  await page.goto(`${LIST}/${accounts.plan.id}/nivel?inscripcion=nada`);
  await expect(main(page).getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
});

for (const role of ["coach", "athlete"] as const) {
  test(`a ${role} cannot reach the athlete profile`, async ({ page }) => {
    const account = role === "coach" ? accounts.coach : accounts.edit;
    await login(page, account.username, account.password);
    const home = role === "coach" ? /\/entrenador$/ : ATHLETE_SIGNED_IN;
    await expect(page).toHaveURL(home);
    for (const path of [profilePath(accounts.plan), `${profilePath(accounts.plan)}/retirar`]) {
      await page.goto(path);
      await expect(page).toHaveURL(home);
    }
  });
}

test("unauthenticated profile URLs go to /login", async ({ page }) => {
  await page.goto(profilePath(accounts.plan));
  await expect(page).toHaveURL(/\/login$/);
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`athlete profile at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("profile, change level, status screens and 404 have no WCAG 2.2 AA axe violations", async ({
      page,
    }) => {
      // Seven screens with axe (and optional full-page screenshots) in one test.
      test.setTimeout(120_000);
      await loginAsAdmin(page);

      await page.goto(profilePath(accounts.plan));
      await expect(main(page).getByRole("heading", { name: "Perfil" })).toBeVisible();
      await screenshot(page, `deportista-perfil-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(`${profilePath(accounts.plan)}?tab=plan`);
      await expect(page.getByRole("form", { name: "Agregar modalidad" })).toBeVisible();
      await page.getByRole("button", { name: "Agregar modalidad" }).click();
      await expect(page.getByRole("form", { name: "Agregar modalidad" }).getByRole("alert")).toBeVisible();
      await screenshot(page, `deportista-plan-${width}`);
      await expectNoAxeViolations(page);

      // S11: the "Cancelar cambio" confirmation of a "Programado" entry.
      await page
        .getByRole("region", { name: "Historial de nivel" })
        .getByRole("button", { name: /^Cancelar cambio Nivel 5/ })
        .click();
      const confirm = page.getByRole("alertdialog", { name: "¿Cancelar el cambio programado?" });
      await expect(confirm).toBeVisible();
      await screenshot(page, `deportista-cancelar-cambio-${width}`);
      await expectNoAxeViolations(page);
      await confirm.getByRole("button", { name: "Volver" }).click();
      await expect(confirm).toHaveCount(0);

      await expect(page.getByRole("region", { name: "Historial de nivel" })).toBeVisible();
      await page.getByRole("link", { name: /^Cambiar Nivel/ }).click();
      await expect(main(page).getByRole("heading", { name: "Cambiar nivel" })).toBeVisible();
      await page.getByRole("button", { name: "Guardar cambio" }).click();
      await expect(field(page, "Aplica desde")).toHaveAccessibleDescription(
        "Elige desde qué fecha aplica el cambio.",
      );
      await screenshot(page, `deportista-cambiar-nivel-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(`${profilePath(accounts.plan)}/inactivar`);
      await page.getByRole("button", { name: "Pasar a Inactiva" }).click();
      await expect(field(page, "Motivo")).toHaveAccessibleDescription("Selecciona un motivo.");
      await field(page, "Motivo").selectOption({ label: "Otro" });
      await page.getByRole("button", { name: "Pasar a Inactiva" }).click();
      await expect(field(page, "¿Cuál es el motivo?")).toHaveAccessibleDescription("Escribe el motivo.");
      await screenshot(page, `deportista-inactivar-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(`${profilePath(accounts.plan)}/retirar`);
      await page.getByRole("button", { name: "Retirar deportista" }).click();
      await expect(main(page).getByRole("alert")).toBeVisible();
      await screenshot(page, `deportista-retiro-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(`${profilePath(accounts.inactive)}/reactivar`);
      await expect(main(page).getByRole("heading", { name: "Reactivar a Prueba Atleta" })).toBeVisible();
      await screenshot(page, `deportista-reactivar-${width}`);
      await expectNoAxeViolations(page);

      await page.goto(`${LIST}/00000000-0000-4000-8000-000000000000`);
      await expect(main(page).getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
      await screenshot(page, `deportista-404-${width}`);
      await expectNoAxeViolations(page);
    });
  });
}

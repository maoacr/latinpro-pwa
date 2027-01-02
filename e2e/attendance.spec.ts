import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { type TestClass, createClassToday, rename, storedAttendance } from "./support/attendance";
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
 * Attendance against a LOCAL Supabase: the coach marks a class, also without signal; the
 * admin checks and corrects it; who marked last wins; role protection and axe (WCAG 2.2
 * AA). Skipped when the local env is not set (see support/local-supabase.ts). Set
 * E2E_SCREENSHOT_DIR to save the implementation screenshots.
 *
 * Every test has its own group with a class today, deleted in afterAll.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const COACH = "/entrenador/asistencia";
const ADMIN = "/admin/asistencia";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia" | "mateo", TestAccount>;
let suffix: string;
let hour = 6;

test.beforeAll(async () => {
  const client = serviceClient();
  suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eattadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eattcoach${suffix}`, role: "coach" }),
    sofia: await createAccount(client, { username: `e2eattsofia${suffix}`, role: "athlete" }),
    mateo: await createAccount(client, { username: `e2eattmateo${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.sofia, "Sofía", "Ramírez");
  await rename(client, accounts.mateo, "Mateo", "Gómez");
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

function newClass(label: string): Promise<TestClass> {
  hour += 1;
  const pad = (value: number) => String(value).padStart(2, "0");
  return createClassToday(serviceClient(), {
    name: `${label} ${suffix}`,
    coach: accounts.coach,
    athletes: [accounts.sofia, accounts.mateo],
    startsAt: `${pad(hour)}:00`,
    endsAt: `${pad(hour + 1)}:00`,
  });
}

async function login(page: Page, account: TestAccount, home: RegExp) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

const choice = (page: Page, athlete: string, label: "Asiste" | "No asiste") =>
  page.getByRole("group", { name: `Asistencia de ${athlete}` }).getByRole("button", { name: label, exact: true });

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  // A toast that is still fading has no final colors: let the transitions end first.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter(({ playState, effect }) => playState === "running" && effect?.getComputedTiming().iterations !== Infinity)
        .map((animation) => animation.finished),
    ),
  );
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-attendance-impl-${name}.png`, fullPage: true });
}

/** Waits until the service worker holds the page, so it can open without signal. */
async function waitForKeptPage(page: Page, path: string) {
  await expect
    .poll(() => page.evaluate(async (kept) => Boolean(await caches.match(kept)), path), { timeout: 15_000 })
    .toBe(true);
}

test("a coach takes the attendance of her class from the agenda", async ({ page }) => {
  const item = await newClass("Agenda");
  await login(page, accounts.coach, /\/entrenador$/);
  await page.getByRole("link", { name: "Agenda", exact: true }).first().click();
  await page.getByRole("link", { name: `Pasar asistencia de ${item.name}` }).click();
  await expect(page).toHaveURL(new RegExp(`${COACH}\\?clase=${item.key}$`));
  await expect(page.getByText("Asisten 0 de 2")).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole("button", { name: "Marcar todas presentes" }).click();
  await choice(page, "Mateo Gómez", "No asiste").click();
  await expect(page.getByText("Asisten 1 de 2")).toBeVisible();
  await screenshot(page, "marcar");

  // Leaving with changes asks first.
  await page.getByRole("button", { name: "Volver a las clases" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Seguir editando" }).click();

  await page.getByRole("button", { name: "Guardar asistencia" }).click();
  await expect(page.getByText("Asistencia guardada", { exact: true })).toBeVisible();
  expect(await storedAttendance(serviceClient(), item.groupId)).toEqual({
    [accounts.sofia.id]: "present",
    [accounts.mateo.id]: "absent",
  });

  await page.reload();
  await expect(choice(page, "Mateo Gómez", "No asiste")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Volver a las clases" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: item.name })).toContainText("Registrada");
  await screenshot(page, "clases");
  await expectNoAxeViolations(page);
});

test("a coach marks without signal and it syncs when it comes back", async ({ page, context }) => {
  const item = await newClass("Sin señal");
  await login(page, accounts.coach, /\/entrenador$/);
  await page.goto(COACH);
  await expect(page.getByRole("link", { name: new RegExp(item.name) })).toBeVisible();
  await waitForKeptPage(page, COACH);

  await context.setOffline(true);
  await page.goto(`${COACH}?clase=${item.key}`);
  await expect(page.getByText(/^Sin conexión desde las/)).toBeVisible();
  await expect(page.getByText(/^Puedes seguir marcando\./)).toBeVisible();
  await page.getByRole("button", { name: "Marcar todas presentes" }).click();
  await page.getByRole("button", { name: "Guardar asistencia" }).click();
  await expect(page.getByText("2 registros pendientes de sincronizar")).toBeVisible();
  await screenshot(page, "sin-conexion");

  // The marks outlive the page.
  await page.reload();
  await expect(page.getByText("2 registros pendientes de sincronizar")).toBeVisible();
  expect(await storedAttendance(serviceClient(), item.groupId)).toEqual({});

  await context.setOffline(false);
  await expect
    .poll(() => storedAttendance(serviceClient(), item.groupId), { timeout: 15_000 })
    .toEqual({ [accounts.sofia.id]: "present", [accounts.mateo.id]: "present" });
  await expect(page.getByText(/pendientes? de sincronizar/i)).toHaveCount(0);

  // The page asks for its data again after sending the marks. Without cookies that answer would take
  // it to "sesión expirada" in the middle of the next step.
  await page.waitForLoadState("networkidle");

  // The copy of the page holds names: the login page deletes it.
  await context.clearCookies();
  await page.goto("/login");
  await expect
    .poll(() => page.evaluate(async (kept) => Boolean(await caches.match(kept)), COACH), { timeout: 15_000 })
    .toBe(false);
});

test("the admin corrects it, the last mark wins and the coach sees who changed it", async ({ page, context, browser }) => {
  const item = await newClass("Corrección");
  await login(page, accounts.coach, /\/entrenador$/);
  await page.goto(`${COACH}?clase=${item.key}`);
  await page.getByRole("button", { name: "Marcar todas presentes" }).click();
  await page.getByRole("button", { name: "Guardar asistencia" }).click();
  await expect(page.getByText("Asistencia guardada", { exact: true })).toBeVisible();
  await waitForKeptPage(page, COACH);

  // Without signal, the coach changes Mateo…
  await context.setOffline(true);
  await choice(page, "Mateo Gómez", "No asiste").click();
  await page.getByRole("button", { name: "Guardar asistencia" }).click();
  await expect(page.getByText("1 registro pendiente de sincronizar")).toBeVisible();

  // …and later the admin records him absent and then present again.
  const adminContext = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const admin = await adminContext.newPage();
  await login(admin, accounts.admin, /\/admin$/);
  await admin.getByRole("link", { name: "Asistencia", exact: true }).first().click();
  await expect(admin).toHaveURL(new RegExp(`${ADMIN}$`));
  const row = admin.getByRole("listitem").filter({ hasText: item.name });
  await expect(row).toContainText("2 de 2 asisten");
  await screenshot(admin, "admin-clases");
  await expectNoAxeViolations(admin);
  await row.getByRole("link").click();
  await expect(admin.getByRole("region", { name: "Registro de cambios" }).getByRole("listitem")).toHaveCount(2);
  for (const status of ["Ausente", "Presente"]) {
    await admin.getByRole("button", { name: /^Corregir asistencia de Mateo Gómez/ }).click();
    await admin.getByRole("alertdialog").getByRole("button", { name: status }).click();
    if (status === "Ausente") await expectNoAxeViolations(admin);
    await admin.getByRole("button", { name: "Guardar cambio" }).click();
    await expect(admin.getByRole("alertdialog")).toHaveCount(0);
  }
  const log = admin.getByRole("region", { name: "Registro de cambios" }).getByRole("listitem");
  await expect(log.first()).toContainText("Mateo Gómez · De Ausente a Presente");
  await screenshot(admin, "admin-clase");
  await expectNoAxeViolations(admin);

  // Her profile shows the same class.
  await admin.goto(`/admin/deportistas/${accounts.mateo.id}?tab=asistencia`);
  await expect(admin.getByRole("region", { name: "Clases del mes" }).getByRole("listitem").filter({ hasText: item.name })).toContainText(
    "Asistió",
  );
  await screenshot(admin, "ficha");
  await expectNoAxeViolations(admin);
  await adminContext.close();

  // The mark of the coach arrives last but was made first.
  await context.setOffline(false);
  const alert = page.getByRole("alert").filter({ hasText: "Otra persona cambió esta asistencia" });
  await expect(alert).toContainText('Mateo Gómez figura como "Presente" por Prueba Admin.', { timeout: 15_000 });
  await expect(choice(page, "Mateo Gómez", "Asiste")).toHaveAttribute("aria-pressed", "true");
  await screenshot(page, "conflicto");
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Aceptar el valor final" }).click();
  await expect(alert).toHaveCount(0);
  expect((await storedAttendance(serviceClient(), item.groupId))[accounts.mateo.id]).toBe("present");
});

test("athletes and visitors cannot reach the attendance", async ({ page, request }) => {
  expect((await request.post("/api/asistencia", { data: { sentAt: new Date().toISOString(), marks: [] } })).ok()).toBe(false);
  await page.goto(COACH);
  await expect(page).toHaveURL(/\/login/);
  await login(page, accounts.sofia, /\/deportista$/);
  for (const path of [COACH, ADMIN]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/deportista$/);
  }
});

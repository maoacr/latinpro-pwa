import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, expect, test } from "@playwright/test";

import { type TestClass, createClassToday, rename } from "./support/attendance";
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
  type TestPackage,
  bogotaMonth,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  setPlan,
  spanishMonth,
} from "./support/plans";

/*
 * Reading without signal (ADR-0027) against a LOCAL Supabase (skipped when the local env is not
 * set, see support/local-supabase.ts): what each role opens, what was never kept, the way back
 * when the signal returns, and who can read it after signing out. With axe (WCAG 2.2 AA) on a
 * phone, a tablet and a computer. Marking attendance without signal is in attendance.spec.ts.
 * Set E2E_SCREENSHOT_DIR to save the implementation screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const PRICE = 213_000;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia" | "mateo", TestAccount>;
let pkg: TestPackage;
let training: TestClass;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eoffadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eoffcoach${suffix}`, role: "coach" }),
    sofia: await createAthleteWithoutPlan(client, { username: `e2eoffsofia${suffix}`, level: 5 }),
    mateo: await createAccount(client, { username: `e2eoffmateo${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.coach, "Laura", "Pérez");
  await rename(client, accounts.sofia, "Sofía", "Ramírez");
  await rename(client, accounts.mateo, "Mateo", "Gómez");
  pkg = await createPackage(client, { modality: "competitive", level: 5, priceCop: PRICE });
  await setPlan(client, accounts.sofia.id, { packageId: pkg.id, personalizedQty: 0, effectiveMonth: bogotaMonth() });
  training = await createClassToday(client, {
    name: `Sin señal ${suffix}`,
    coach: accounts.coach,
    athletes: [accounts.sofia],
    startsAt: "04:30",
    endsAt: "23:59",
  });
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().eq("coach_id", accounts.coach.id);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await cleanup(client, Object.values(accounts));
  await deletePackages(client, [pkg]);
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, account: TestAccount, home: RegExp) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(home);
}

/** Address of every copy this device keeps of a page. */
const keptPages = (page: Page) =>
  page.evaluate(async () => {
    const kept = await (await caches.open("latinpro-pages-v1")).keys();
    return kept.map(({ url }) => new URL(url).pathname).sort();
  });

const waitForCopies = (page: Page, paths: string[]) =>
  expect.poll(() => keptPages(page), { timeout: 15_000 }).toEqual(paths);

/** The page without data of anybody, the last thing the service worker keeps. */
const waitForBasics = (page: Page) =>
  expect
    .poll(() => page.evaluate(async () => Boolean(await caches.match("/sin-conexion"))), { timeout: 15_000 })
    .toBe(true);

async function signInAndLoseSignal(page: Page, context: BrowserContext, account: TestAccount, area: string, paths: string[]) {
  await login(page, account, new RegExp(`${area}$`));
  await waitForCopies(page, paths);
  await waitForBasics(page);
  await context.setOffline(true);
}

/** axe at every size, without content cut on the sides. */
async function expectGoodAtEverySize(page: Page, name: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    await expect(page).toHaveTitle(/\S/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/latinpro-offline-impl-${name}-${size.width}.png`, fullPage: true });
  }
}

const note = (page: Page) => page.getByRole("main").getByText(/^Sin conexión\. Estos datos son del /);

test("an athlete reads her classes and her plan, and the app goes on by itself", async ({ page, context }) => {
  const client = serviceClient();
  await signInAndLoseSignal(page, context, accounts.sofia, "/deportista", ["/deportista/sin-conexion"]);

  // The screen that was open stays, and says it.
  await expect(page.getByText(/^Sin conexión desde las \d\d:\d\d\./)).toBeVisible();
  await expect(page.getByText("Hola, Sofía")).toBeVisible();
  await expectGoodAtEverySize(page, "abierta");
  await page.setViewportSize(SIZES[0]);

  // From a link of the app.
  const nav = page.getByRole("navigation", { name: "Navegación principal" });
  await nav.getByRole("link", { name: "Mis clases" }).click();
  await expect(note(page)).toBeVisible();
  await expect(page).toHaveURL(/\/deportista\/sin-conexion\?de=%2Fdeportista%2Fclases$/);
  const main = page.getByRole("main");
  await expect(main.getByText(new RegExp(`^04:30 a 23:59 · ${training.name}$`)).first()).toBeVisible();
  await expect(main.getByRole("region", { name: `Plan de ${spanishMonth(bogotaMonth())}` })).toContainText(pkg.name);
  await expect(main.getByRole("note")).toHaveCount(0);
  // No amounts on the device.
  const html = await page.content();
  expect(html).not.toContain("213.000");
  expect(html).not.toContain(`:${PRICE}`);
  await expectGoodAtEverySize(page, "deportista");
  await page.setViewportSize(SIZES[0]);

  // What needs a connection says so, and "Reintentar" too.
  await nav.getByRole("link", { name: "Pagos" }).click();
  await expect(main.getByRole("note")).toHaveText('"Pagos" necesita conexión. Se abrirá cuando vuelva la señal.');
  await main.getByRole("button", { name: "Reintentar" }).click();
  await expect(main.getByText("Todavía no hay conexión.")).toBeVisible();

  // Meanwhile her group changes its name: with signal she reads the current one.
  const renamed = `${training.name} nuevo`;
  const change = await client.from("groups").update({ name: renamed }).eq("id", training.groupId);
  expect(change.error).toBeNull();
  await page.goto("/deportista/clases");
  await expect(main.getByText(renamed)).toHaveCount(0);
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/deportista\/clases$/, { timeout: 20_000 });
  await expect(main.getByText(new RegExp(`^${renamed} · `)).first()).toBeVisible();
  const back = await client.from("groups").update({ name: training.name }).eq("id", training.groupId);
  expect(back.error).toBeNull();
});

test("the icon of the app opens for the coach what she keeps, and the attendance", async ({ page, context }) => {
  await signInAndLoseSignal(page, context, accounts.coach, "/entrenador", [
    "/entrenador/asistencia",
    "/entrenador/sin-conexion",
  ]);
  await page.goto("/login");
  await expect(note(page)).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByText(new RegExp(`^04:30 a 23:59 · ${training.name}`)).first()).toBeVisible();
  await expectGoodAtEverySize(page, "entrenador");

  await main.getByRole("link", { name: "Pasar asistencia" }).click();
  await expect(page).toHaveURL(/\/entrenador\/asistencia$/);
  await expect(main.getByRole("link", { name: new RegExp(training.name) })).toBeVisible();

  // The record of an athlete has health data: it is never on the device.
  await page.goto("/entrenador/deportistas");
  await expect(main.getByRole("note")).toHaveText('"Deportistas" necesita conexión. Se abrirá cuando vuelva la señal.');
});

test("the admin reads the timetable of the academy", async ({ page, context }) => {
  await signInAndLoseSignal(page, context, accounts.admin, "/admin", ["/admin/asistencia", "/admin/sin-conexion"]);
  await page.goto("/admin/horarios");
  await expect(note(page)).toBeVisible();
  const row = page.getByRole("main").getByRole("listitem").filter({ hasText: training.name }).first();
  await expect(row).toContainText("Gimnasia artística · Laura Pérez");
  await expectGoodAtEverySize(page, "admin");
});

test("nobody reads the copy after she signs out, and the next person only her own", async ({ page, context }) => {
  await login(page, accounts.sofia, /\/deportista$/);
  await waitForCopies(page, ["/deportista/sin-conexion"]);
  await waitForBasics(page);

  // Without signal the session stays open, but nothing is left to read.
  await context.setOffline(true);
  const signOut = async () => {
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
  };
  await signOut();
  await expect(page.getByRole("alertdialog").getByRole("alert")).toContainText("No pudimos cerrar la sesión.");
  await waitForCopies(page, []);
  await page.goto("/deportista/clases");
  await expect(page.getByText("Este dispositivo no tiene información guardada para ver sin señal.")).toBeVisible();
  await expect(page.getByText(training.name)).toHaveCount(0);
  await expectGoodAtEverySize(page, "nada-guardado");

  await context.setOffline(false);
  await expect(page).toHaveURL(/\/deportista\/clases$/, { timeout: 20_000 });
  await waitForCopies(page, ["/deportista/sin-conexion"]);
  await signOut();
  await expect(page).toHaveURL(/\/login$/);
  await waitForCopies(page, []);

  await login(page, accounts.mateo, /\/deportista$/);
  await waitForCopies(page, ["/deportista/sin-conexion"]);
  await context.setOffline(true);
  await page.goto("/deportista/clases");
  await expect(note(page)).toBeVisible();
  await expect(page.getByText(training.name)).toHaveCount(0);
  expect(await page.content()).not.toContain("Sofía");
});

test("an account that was deactivated leaves nothing on the device", async ({ page }) => {
  const client = serviceClient();
  await login(page, accounts.mateo, /\/deportista$/);
  await waitForCopies(page, ["/deportista/sin-conexion"]);
  const setStatus = async (status: "active" | "inactive") => {
    const { error } = await client
      .from("profiles")
      .update({ status, status_reason_kind: status === "active" ? null : "economic" })
      .eq("id", accounts.mateo.id);
    if (error) throw new Error(`profiles: ${error.message}`);
  };
  await setStatus("inactive");
  try {
    await page.goto("/deportista/clases");
    await expect(page).toHaveURL(/\/login$/);
    await waitForCopies(page, []);
  } finally {
    await setStatus("active");
  }
});

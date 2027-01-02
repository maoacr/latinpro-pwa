import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { enrollAthlete } from "./support/athletes";
import { bogotaToday, rename } from "./support/attendance";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { giveCredits, setCoachHours, storedClasses } from "./support/personalized";
import { bogotaMonth } from "./support/plans";

/*
 * Hours of the academy and the coaches, closures and personalized classes (ADR-0038) against
 * a LOCAL Supabase (skipped when the local env is not set, see support/local-supabase.ts),
 * with axe (WCAG 2.2 AA) at the mobile and desktop sizes. Set E2E_SCREENSHOT_DIR to save the
 * implementation screenshots.
 *
 * Credits are of the next month, so there are always free hours with 24 hours of notice. The
 * usual hours of the academy are shared by every spec: here only a date is closed, one where
 * the group of this run has the only class of those hours.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];
const MINE = "/deportista/clases/personalizadas";
const ADMIN = "/admin/personalizados";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia" | "mateo", TestAccount>;
let suffix: string;
/** Surname of the athletes of this worker. */
let surname: string;

test.beforeAll(async () => {
  const client = serviceClient();
  suffix = runSuffix();
  surname = `Personalizada${suffix}`;
  accounts = {
    sofia: await createAccount(client, { username: `e2eprivsofia${suffix}`, role: "athlete" }),
    mateo: await createAccount(client, { username: `e2eprivmateo${suffix}`, role: "athlete" }),
    admin: await createAccount(client, { username: `e2eprivadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eprivcoach${suffix}`, role: "coach" }),
  };
  await rename(client, accounts.sofia, "Sofía", surname);
  await rename(client, accounts.mateo, "Mateo", surname);
  // No spec creates packages of this level: one would send an athlete without a plan to choose it.
  await enrollAthlete(client, accounts.sofia.id, { modality: "competitive", level: 3 });
  await enrollAthlete(client, accounts.mateo.id, { modality: "competitive", level: 3 });
  await setCoachHours(client, accounts.coach, "08:00", "12:00");
  await giveCredits(client, accounts.sofia, bogotaMonth(1), 2);
  await giveCredits(client, accounts.mateo, bogotaMonth(1), 1);
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  // Her classes leave with the athlete: the credits they used are append-only on their own.
  await cleanup(client, [accounts.sofia, accounts.mateo]);
  const { error } = await client.from("groups").delete().eq("coach_id", accounts.coach.id);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await cleanup(client, [accounts.admin, accounts.coach]);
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

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** axe at every size, without content cut on the sides. */
async function expectGoodAtEverySize(page: Page, name: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await expectNoAxeViolations(page);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/latinpro-personalized-impl-${name}-${size.width}.png`, fullPage: true });
  }
}

// Next keeps the route it leaves in the DOM, hidden: always look in the visible form.
const form = (page: Page) => page.locator("form:visible");

/** Chooses one of the days with free hours of the calendar, counted from 0, and one of its hours. */
async function pickHour(page: Page, { day, hour }: { day: number; hour: string }) {
  const days = form(page).getByRole("grid").getByRole("button", { name: /hora(s)? libre(s)?$/ });
  await days.and(page.locator('[aria-disabled="false"]')).nth(day).click();
  // The radio is covered by its own label.
  await form(page).getByRole("radio", { name: new RegExp(`^${hour} a`) }).check({ force: true });
}

test("an athlete books, moves and cancels her own class", async ({ page }) => {
  const client = serviceClient();
  await login(page, accounts.sofia, /\/deportista$/);
  const main = page.getByRole("main");
  await expect(main.getByText("2 clases por agendar")).toBeVisible();
  await main.getByRole("link", { name: "Agendar clase" }).click();
  await expect(page).toHaveURL(new RegExp(`${MINE}/agendar$`));

  // No hour yet: it says what is missing. Nobody asks her for a coach (L109).
  await expect(form(page).getByLabel("Entrenador")).toHaveCount(0);
  await form(page).getByRole("button", { name: "Agendar clase" }).click();
  await expect(page.getByText("Elige la hora.")).toBeVisible();
  // With the keyboard, one day later.
  await form(page).getByRole("grid").getByRole("button", { pressed: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(form(page).getByRole("grid").locator('button[tabindex="0"]')).toBeFocused();
  await pickHour(page, { day: 0, hour: "09:00" });
  await expectGoodAtEverySize(page, "agendar");
  await form(page).getByRole("button", { name: "Agendar clase" }).click();
  await expect(page.getByText("Clase agendada", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${MINE}$`));
  const upcoming = page.getByRole("region", { name: "Próximas", exact: true });
  await expect(upcoming.getByRole("link")).toHaveCount(1);
  await expect(upcoming).toContainText("09:00 a 10:00");
  await expect(upcoming).toContainText("Entrenador por asignar");
  await expectGoodAtEverySize(page, "deportista");

  // Move it an hour later: it applies at once, without anybody's approval.
  await upcoming.getByRole("link").click();
  await page.getByRole("link", { name: "Mover clase" }).click();
  await pickHour(page, { day: 0, hour: "11:00" });
  await form(page).getByRole("button", { name: "Mover clase" }).click();
  await expect(page.getByText("Clase movida", { exact: true })).toBeVisible();
  const detail = page.getByRole("region", { name: "Clase personalizada" });
  await expect(detail).toContainText("11:00 a 12:00");
  await expect(detail).toContainText(/Antes: .* · 09:00/);
  await expectGoodAtEverySize(page, "detalle");

  // Cancel it: she gets it back.
  await page.getByRole("button", { name: "Cancelar clase" }).click();
  const dialog = page.getByRole("alertdialog", { name: "¿Cancelar esta clase personalizada?" });
  await expect(dialog).toContainText("Recuperas tu clase");
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Cancelar clase" }).click();
  await expect(page.getByText("La cancelaste tú.")).toBeVisible();
  expect((await storedClasses(client, accounts.sofia)).map(({ status }) => status)).toEqual(["cancelled"]);
  await page.goto("/deportista/clases");
  await expect(page.getByRole("region", { name: "Clases personalizadas" })).toContainText("2 clases por agendar.");
  await expectGoodAtEverySize(page, "mis-clases");
});

test("an admin books for her and assigns the coach, who sees it, and she reads why it was cancelled", async ({ page, browser }) => {
  await login(page, accounts.admin, /\/admin$/);
  await page.goto(`/admin/deportistas/${accounts.mateo.id}?tab=personalizados`);
  await expectGoodAtEverySize(page, "ficha");
  await page.getByRole("link", { name: "Agendar clase" }).click();
  await expect(page.getByRole("combobox", { name: "Deportista", exact: true })).toHaveValue(accounts.mateo.id);
  await pickHour(page, { day: 1, hour: "10:00" });
  await expectGoodAtEverySize(page, "admin-agendar");
  await form(page).getByRole("button", { name: "Agendar clase" }).click();
  // The class opens, to assign who gives it (L109).
  await expect(page).toHaveURL(new RegExp(`${ADMIN}/[0-9a-f-]{36}$`));
  const assign = page.getByRole("form", { name: "Asignar entrenador" });
  const coachOption = assign.locator(`input[value="${accounts.coach.id}"]`);
  await expect(coachOption).toHaveAccessibleDescription("Libre a esa hora");
  await expectGoodAtEverySize(page, "asignar");
  await page.goto(ADMIN);
  const mine = { name: new RegExp(`Mateo ${surname}`) };
  await page.getByRole("region", { name: "Sin entrenador" }).getByRole("link", mine).click();
  await coachOption.check({ force: true });
  await assign.getByRole("button", { name: "Asignar entrenador" }).click();
  await expect(page.getByText("Entrenador asignado", { exact: true })).toBeVisible();
  await expect(page.getByRole("form", { name: "Cambiar entrenador" })).toBeVisible();
  await page.goto(ADMIN);
  const row = page.getByRole("region", { name: "Próximas clases" }).getByRole("link", { name: new RegExp(`Mateo ${surname}`) });
  await expect(row).toContainText("10:00 a 11:00");
  await expectGoodAtEverySize(page, "admin");

  const coachContext = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const coach = await coachContext.newPage();
  await login(coach, accounts.coach, /\/entrenador$/);
  // In this week it is in its day; later, with the following ones.
  const [stored] = await storedClasses(serviceClient(), accounts.mateo);
  await coach.goto(`/entrenador/agenda?dia=${new Date(`${stored.class_date}T12:00:00Z`).getUTCDay() || 7}`);
  const list = coach.getByRole("region", { name: /^(Personalizadas de 10:00|Próximas personalizadas)/ });
  await expect(list).toContainText("10:00 a 11:00");
  const booked = list.getByRole("link", { name: new RegExp(`Mateo ${surname}`) });
  await expectGoodAtEverySize(coach, "agenda");
  await booked.click();
  await expect(coach.getByRole("heading", { level: 1, name: "Clase personalizada" })).toBeVisible();
  await expect(coach.getByRole("button", { name: "Cancelar clase" })).toHaveCount(0);
  await expectNoAxeViolations(coach);
  await coachContext.close();

  await row.click();
  await page.getByRole("button", { name: "Cancelar clase" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Motivo").selectOption("Evento o competencia");
  await dialog.getByRole("button", { name: "Cancelar clase" }).click();
  await expect(page.getByText("Motivo: Evento o competencia")).toBeVisible();

  const athleteContext = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const athlete = await athleteContext.newPage();
  await login(athlete, accounts.mateo, /\/deportista$/);
  await expect(athlete.getByRole("region", { name: "Cambios en tus clases" })).toContainText("Evento o competencia");
  await expect(athlete.getByText("1 clase por agendar")).toBeVisible();
  await expectGoodAtEverySize(athlete, "inicio-cambios");
  await athleteContext.close();
});

test("closing some hours asks whether the group classes are made up", async ({ page }) => {
  const client = serviceClient();
  // Four to six weeks ahead, never on a weekday the other specs use (today, Saturday, Sunday).
  const today = new Date(`${bogotaToday()}T12:00:00Z`);
  const day = [28, 29, 30, 31, 32, 33]
    .map((days) => new Date(today.getTime() + days * 86_400_000))
    .find((date) => ![0, 6, today.getUTCDay()].includes(date.getUTCDay()))!;
  const date = day.toISOString().slice(0, 10);
  const discipline = await client.from("disciplines").select("id").eq("name", "Porras").single();
  const name = `Cierre ${suffix}`;
  const group = await client
    .from("groups")
    .insert({ name, discipline_id: discipline.data!.id, recreational: true, coach_id: accounts.coach.id })
    .select("id")
    .single();
  if (group.error) throw new Error(`groups: ${group.error.message}`);
  const slot = await client
    .from("schedules")
    .insert({ group_id: group.data.id, weekday: day.getUTCDay(), starts_at: "19:00", ends_at: "20:00" });
  if (slot.error) throw new Error(`schedules: ${slot.error.message}`);

  await login(page, accounts.admin, /\/admin$/);
  await page.goto("/admin/horarios");
  await page.getByRole("link", { name: "Horario de la academia" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Horario de la academia" })).toBeVisible();
  await expectGoodAtEverySize(page, "horario-academia");

  await page.getByRole("button", { name: "Agregar cierre o fecha" }).click();
  const closing = page.getByRole("form", { name: "Agregar cierre o fecha" });
  await closing.getByLabel("Motivo").selectOption("Otro motivo");
  await closing.getByLabel("¿Cuál es el motivo?").fill(`Evento ${suffix}`);
  await closing.getByLabel("Primer día").fill(date);
  await closing.getByLabel("Todo el día").click();
  await closing.getByLabel("Desde").fill("19:00");
  await closing.getByLabel("Hasta").fill("20:00");
  await closing.getByRole("button", { name: "Guardar fecha" }).click();

  const dialog = page.getByRole("alertdialog", { name: "Este cambio afecta clases" });
  await expect(dialog).toContainText(name);
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Confirmar cambio" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Elige si se reponen o no.");
  await dialog.getByRole("button", { name: "Se reponen", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirmar cambio" }).click();
  await expect(page.getByText("Fecha guardada", { exact: true })).toBeVisible();
  const pending = page.getByRole("region", { name: "Clases canceladas y por reponer" }).getByRole("listitem").filter({ hasText: name });
  await expect(pending).toContainText("Por reponer");

  const stored = await client.from("cancelled_group_classes").select("class_date, makeup, makeup_date").eq("group_id", group.data.id);
  expect(stored.data).toEqual([{ class_date: date, makeup: true, makeup_date: null }]);
  const removed = await client.from("hours_exceptions").delete().eq("reason", `Evento ${suffix}`);
  if (removed.error) throw new Error(`hours_exceptions cleanup: ${removed.error.message}`);
});

/** Middle height of an element, to compare what must share a line. */
async function middle(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("The element is not on screen");
  return box.y + box.height / 2;
}

/** On a computer the actions of a day share a line, and a day without hours keeps them next to its name. */
async function expectAlignedDays(page: Page) {
  const day = (name: string) => form(page).getByRole("group", { name, exact: true });
  const add = (name: string) => page.getByRole("button", { name: `Agregar horas al ${name}` });
  const copy = page.getByRole("button", { name: "Usar las horas del martes toda la semana" });
  expect(Math.abs((await middle(add("martes"))) - (await middle(copy)))).toBeLessThanOrEqual(1);

  await day("Lunes").getByRole("button", { name: /^Quitar las horas/ }).click();
  const name = day("Lunes").locator("span", { hasText: /^Lunes$/ });
  expect(Math.abs((await middle(name)) - (await middle(add("lunes"))))).toBeLessThanOrEqual(1);

  const last = await day("Domingo").boundingBox();
  const save = await page.getByRole("button", { name: "Guardar horario" }).boundingBox();
  expect((save?.y ?? Infinity) - ((last?.y ?? 0) + (last?.height ?? 0))).toBeLessThanOrEqual(48);
  await page.reload();
}

test("an admin sets the hours of a coach", async ({ page }) => {
  await login(page, accounts.admin, /\/admin$/);
  await page.goto(`/admin/entrenadores/${accounts.coach.id}/horario`);
  await expect(page.getByRole("heading", { level: 1, name: "Horario del entrenador" })).toBeVisible();
  await expect(page.getByLabel("Domingo, desde")).toHaveValue("08:00");
  await expectGoodAtEverySize(page, "horario-entrenador");
  await expectAlignedDays(page);
  await page.getByRole("button", { name: "Agregar horas al domingo" }).click();
  await page.getByRole("button", { name: "Guardar horario" }).click();
  await expect(page.getByText("Horario guardado", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Domingo, desde")).toHaveCount(2);
});

test("a new coach has the hours of the academy until the admin says otherwise (L81)", async ({ page }) => {
  const client = serviceClient();
  const coach = await createAccount(client, { username: `e2eprivnueva${suffix}`, role: "coach" });
  try {
    await login(page, accounts.admin, /\/admin$/);
    const hers = `/admin/entrenadores/${coach.id}/horario`;
    await page.goto(hers);
    const source = page.getByLabel("Cuándo da personalizadas", { exact: true });
    await expect(source).toHaveValue("academy");
    await expect(form(page).getByRole("listitem")).toHaveCount(7);
    await expect(page.getByLabel("Lunes, desde")).toHaveCount(0);
    await expectGoodAtEverySize(page, "horario-entrenador-academia");

    // Nobody loaded her hours, and she is already free for a class at an hour of the academy.
    const [year, month] = bogotaMonth(1).split("-");
    const waiting = await client
      .from("personalized_classes")
      .insert({ athlete_id: accounts.sofia.id, class_date: `${year}-${month}-20`, starts_at: "08:00", ends_at: "09:00" })
      .select("id")
      .single();
    if (waiting.error) throw new Error(`personalized_classes: ${waiting.error.message}`);
    const option = page.locator(`input[type="radio"][value="${coach.id}"]`);
    await page.goto(`${ADMIN}/${waiting.data.id}`);
    await expect(option).toHaveAccessibleDescription("Libre a esa hora");
    await page.goto(hers);

    // Her own hours start from the ones of the academy, and she keeps them until she follows it again.
    await source.selectOption("own");
    await expect(page.getByLabel("Lunes, desde").first()).not.toHaveValue("");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText("Horario guardado", { exact: true })).toBeVisible();
    await page.goto(hers);
    await expect(source).toHaveValue("own");

    await source.selectOption("none");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText("Horario guardado", { exact: true })).toBeVisible();
    await page.goto("/admin/entrenadores");
    const row = page.getByRole("listitem").filter({ has: page.locator(`a[href="${hers}"]`) });
    await expect(row).toContainText("No da personalizadas");
    // The admin is told, and can still choose her.
    await page.goto(`${ADMIN}/${waiting.data.id}`);
    await expect(option).toHaveAccessibleDescription("No trabaja a esa hora");
    await expect(option).toBeEnabled();

    await page.goto(hers);
    await source.selectOption("academy");
    await page.getByRole("button", { name: "Guardar horario" }).click();
    await expect(page.getByText("Horario guardado", { exact: true })).toBeVisible();
    await page.goto(hers);
    await expect(source).toHaveValue("academy");
  } finally {
    await cleanup(client, [coach]);
  }
});

test("only an admin opens the hours and the classes of everybody", async ({ page }) => {
  await login(page, accounts.sofia, /\/deportista$/);
  for (const path of [ADMIN, "/admin/horarios/academia"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/deportista$/);
  }
});

import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { addDays, bogotaDate, longDay, mondayOf } from "../src/lib/attendance/dates";
import { enrollAthlete } from "./support/athletes";
import { rename } from "./support/attendance";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { setCoachHours } from "./support/personalized";

/*
 * The week of the three roles (ADR-0038, brief 4.2, 5.4 and 6.5) against a LOCAL Supabase
 * (skipped when the local env is not set, see support/local-supabase.ts): the admin's calendar
 * with groups, personalized classes and what was cancelled, the hours a coach reads, and "Lista
 * / Semana" with the detail of a class for the athlete. With axe (WCAG 2.2 AA) and the alignment
 * only a real browser can measure, on a phone, a tablet and a computer. Set E2E_SCREENSHOT_DIR
 * to save the implementation screenshots.
 *
 * Everything happens two weeks ahead, in hours no other spec uses.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const MONDAY = addDays(mondayOf(bogotaDate(new Date())), 14);
const TUESDAY = addDays(MONDAY, 1);
const THURSDAY = addDays(MONDAY, 3);

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia", TestAccount>;
let groupName: string;
let surname: string;

const must = <T>({ data, error }: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (error || !data) throw new Error(`${what}: ${error?.message}`);
  return data;
};

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  surname = `Semana${suffix}`;
  groupName = `Semana ${suffix}`;
  accounts = {
    admin: await createAccount(client, { username: `e2eweekadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eweekcoach${suffix}`, role: "coach" }),
    sofia: await createAccount(client, { username: `e2eweeksofia${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.sofia, "Sofía", surname);
  await rename(client, accounts.coach, "Laura", surname);
  // No spec creates packages of this level: one would send her to choose a plan.
  await enrollAthlete(client, accounts.sofia.id, { modality: "competitive", level: 3 });
  await setCoachHours(client, accounts.coach, "08:00", "12:00");

  const discipline = must(await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single(), "disciplines");
  const group = must(
    await client
      .from("groups")
      .insert({ name: groupName, discipline_id: discipline.id, modality: "competitive", level: 3, coach_id: accounts.coach.id })
      .select("id")
      .single(),
    "groups",
  );
  must(
    await client
      .from("schedules")
      .insert([2, 4].map((weekday) => ({ group_id: group.id, weekday, starts_at: "14:15", ends_at: "15:15" })))
      .select("id"),
    "schedules",
  );
  must(
    await client
      .from("athlete_group_memberships")
      .insert({ athlete_id: accounts.sofia.id, group_id: group.id, from_date: "2026-01-01" })
      .select("id"),
    "athlete_group_memberships",
  );
  // Thursday does not happen: it is made up on Tuesday, before the usual class.
  must(
    await client
      .from("cancelled_group_classes")
      .insert({
        group_id: group.id, class_date: THURSDAY, starts_at: "14:15", ends_at: "15:15", reason: "Mantenimiento",
        makeup: true, makeup_date: TUESDAY, makeup_starts_at: "10:15", makeup_ends_at: "11:15",
      })
      .select("id"),
    "cancelled_group_classes",
  );
  must(
    await client
      .from("personalized_classes")
      .insert({ athlete_id: accounts.sofia.id, coach_id: accounts.coach.id, class_date: TUESDAY, starts_at: "08:00", ends_at: "09:00" })
      .select("id"),
    "personalized_classes",
  );
  must(
    await client
      .from("hours_exceptions")
      .insert({ coach_id: accounts.coach.id, kind: "closed", from_date: THURSDAY, to_date: THURSDAY, reason: "Curso de jueces" })
      .select("id"),
    "hours_exceptions",
  );
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  await cleanup(client, [accounts.sofia]);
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

/** axe at every size, without content cut on the sides; `check` measures what the size shows. */
async function expectGoodAtEverySize(page: Page, name: string, check?: (width: number) => Promise<void>) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await expect(page).toHaveTitle(/\S/);
    expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
    await check?.(size.width);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/latinpro-week-impl-${name}-${size.width}.png`, fullPage: true });
  }
}

const boxes = (locator: Locator) =>
  locator.evaluateAll((elements) =>
    elements.map((element) => {
      const { top, left, right, width, height } = element.getBoundingClientRect();
      return { top, left, right, width, height, overflows: element.scrollWidth > element.clientWidth + 1 };
    }),
  );
const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

/** The parts of a bar share a line and a height, and no text leaves its part. */
async function expectLevel(items: Locator, { sameWidth }: { sameWidth: boolean }) {
  const found = await boxes(items);
  expect(found.length).toBeGreaterThan(1);
  expect(spread(found.map(({ top }) => top))).toBeLessThanOrEqual(1);
  expect(spread(found.map(({ height }) => height))).toBeLessThanOrEqual(1);
  if (sameWidth) expect(spread(found.map(({ width }) => width))).toBeLessThanOrEqual(1);
  expect(found.filter(({ overflows }) => overflows)).toEqual([]);
}

const strip = (page: Page) => page.getByRole("group", { name: "Día", exact: true });
const week = (page: Page) => page.getByRole("region", { name: "Semana", exact: true });
const day = (page: Page, date: string) => page.getByRole("region", { name: longDay(date) });

/** From this week to the one of the test, one click at a time. */
async function goToTheWeek(page: Page) {
  for (const monday of [addDays(MONDAY, -7), MONDAY]) {
    await page.getByRole("link", { name: "Semana siguiente" }).click();
    await expect(page).toHaveURL(new RegExp(`semana=${monday}$`));
  }
}

/** The seven days in one line, and the columns of the calendar as wide as each other. */
async function expectAlignedWeek(page: Page, width: number) {
  if (width >= 1280) await expectLevel(week(page).getByRole("heading", { level: 3 }), { sameWidth: true });
  if (await strip(page).isVisible()) await expectLevel(strip(page).getByRole("link"), { sameWidth: width < 768 });
}

test("the admin sees groups, personalized classes and what changed in one calendar", async ({ page }) => {
  await login(page, accounts.admin, /\/admin$/);
  await page.goto("/admin/horarios");
  await goToTheWeek(page);
  await strip(page).getByRole("link", { name: longDay(TUESDAY) }).click();
  await expect(page).toHaveURL(new RegExp(`semana=${MONDAY}&dia=2$`));

  const tuesday = day(page, TUESDAY);
  await expect(tuesday.getByRole("region", { name: "Personalizadas de 08:00 a 09:00" })).toContainText(`Sofía ${surname}`);
  const makeup = tuesday.getByRole("region", { name: "Clases de 10:15 a 11:15" });
  await expect(makeup).toContainText("Reposición");
  await expect(makeup).toContainText("Repone la clase del jueves");
  await expect(tuesday.getByRole("region", { name: "Clases de 14:15 a 15:15" })).toContainText(groupName);
  await expectGoodAtEverySize(page, "admin", (width) => expectAlignedWeek(page, width));

  await strip(page).getByRole("link", { name: longDay(THURSDAY) }).click();
  const thursday = day(page, THURSDAY).getByRole("listitem").filter({ hasText: groupName });
  await expect(thursday).toContainText("Cancelada");
  await expect(thursday).toContainText("Motivo: Mantenimiento");
  await expect(thursday).toContainText("Se repone el martes");
  await page.getByRole("link", { name: "Volver a esta semana" }).click();
  await expect(page).toHaveURL(/\/admin\/horarios$/);
});

test("a coach reads her hours and changes nothing", async ({ page }) => {
  await login(page, accounts.coach, /\/entrenador$/);
  await page.goto("/entrenador/agenda");
  await page.getByRole("link", { name: "Mis horas" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Mis horas" })).toBeVisible();
  const usual = page.getByRole("region", { name: "Semana habitual" }).getByRole("listitem");
  await expect(usual).toHaveCount(7);
  await expect(usual.first()).toContainText("08:00 a 12:00");
  await expect(page.getByRole("region", { name: "Fechas especiales" })).toContainText("Curso de jueces");
  await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
  await expectGoodAtEverySize(page, "horas", async () => {
    // Every range starts at the same place, whatever the day is called.
    expect(spread((await boxes(usual.getByText("08:00 a 12:00"))).map(({ left }) => left))).toBeLessThanOrEqual(1);
  });
});

test("an athlete goes through her week and the detail of a class", async ({ page }) => {
  await login(page, accounts.sofia, /\/deportista$/);
  await page.goto("/deportista/clases");
  await expectGoodAtEverySize(page, "lista", async () => {
    await expectLevel(page.getByRole("group", { name: "Vista" }).getByRole("link"), { sameWidth: true });
    await expectLevel(page.getByRole("group", { name: "Tipo de clase" }).getByRole("link"), { sameWidth: true });
    const arrows = await boxes(page.getByRole("region", { name: "Clases de grupo" }).locator("li a > span:last-child"));
    expect(spread(arrows.map(({ right }) => right))).toBeLessThanOrEqual(1);
  });

  await page.getByRole("link", { name: "Semana", exact: true }).click();
  await expect(page).toHaveURL(/vista=semana&dia=\d$/);
  await goToTheWeek(page);
  await page.setViewportSize(SIZES[0]);
  await strip(page).getByRole("link", { name: longDay(TUESDAY) }).click();
  const tuesday = page.getByRole("region", { name: "Clases del martes" });
  await expect(tuesday.getByRole("listitem")).toHaveText([
    new RegExp(`08:00 a 09:00.*con Laura ${surname}`),
    /10:15 a 11:15.*Reposición/,
    /14:15 a 15:15/,
  ]);
  await expectGoodAtEverySize(page, "semana", (width) => expectAlignedWeek(page, width));

  await page.setViewportSize(SIZES[0]);
  await page.getByRole("link", { name: "Grupales" }).click();
  await expect(tuesday.getByRole("listitem")).toHaveCount(2);
  await strip(page).getByRole("link", { name: longDay(THURSDAY) }).click();
  await page.getByRole("region", { name: "Clases del jueves" }).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: "Clase de grupo" })).toBeVisible();
  const detail = page.getByRole("region", { name: groupName });
  await expect(detail).toContainText("Mantenimiento");
  await expect(detail).toContainText(`Laura ${surname}`);
  await expect(detail).toContainText("Se repone el martes");
  await expectGoodAtEverySize(page, "detalle");

  // Back to the same week, day and kind of class.
  await page.getByRole("link", { name: "Volver a mis clases" }).click();
  await expect(page).toHaveURL(new RegExp(`vista=semana&ver=grupales&semana=${MONDAY}&dia=4$`));
});

test("the class of somebody else's group goes back to the list", async ({ page }) => {
  await login(page, accounts.sofia, /\/deportista$/);
  await page.goto(`/deportista/clases/grupales/00000000-0000-4000-8000-000000000000_${TUESDAY}_1415`);
  await expect(page).toHaveURL(/\/deportista\/clases$/);
});

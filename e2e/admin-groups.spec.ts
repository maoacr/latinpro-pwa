import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { expectAlignedFields } from "./support/form-layout";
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
import { fakePush } from "./support/notices";
import { createAthleteWithoutPlan, createPackage, deletePackages } from "./support/plans";

/*
 * Admin groups and schedules against a LOCAL Supabase: create, edit and delete a group,
 * the grouped day view, the coach's and the athlete's schedules, role protection and axe
 * (WCAG 2.2 AA). Skipped when the local env is not set (see support/local-supabase.ts).
 * Set E2E_SCREENSHOT_DIR to save the implementation screenshots.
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
  // No spec creates packages of this level: one would send an athlete without a plan to choose it.
  await enrollAthlete(client, accounts.athlete.id, { modality: "competitive", level: 3 });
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

const levelMenu = (page: Page) => form(page).getByRole("button", { name: /^Niveles / });

async function addLevel(page: Page, level: string) {
  await levelMenu(page).click();
  await page.getByRole("menuitem", { name: level }).click();
  await expect(removeLevel(page, level)).toBeVisible();
}

const removeLevel = (page: Page, level: string) => form(page).getByRole("button", { name: `Quitar ${level}` });

async function fillGroup(page: Page, name: string, levels: readonly string[] = ["Nivel 5"]) {
  await field(page, "Nombre del grupo").fill(name);
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await field(page, "Entrenador").selectOption(accounts.coach.id);
  for (const level of levels) await addLevel(page, level);
}

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-group-impl-${name}.png`, fullPage: true });
}

/** Row of the open day; the "Semana" calendar of wide screens names every group too. */
const row = (page: Page, name: string) =>
  page
    .getByRole("region", { name: /^(Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo) \d/ })
    .getByRole("listitem")
    .filter({ hasText: name });

/** Opens a day of the week; the headings of the calendar lead to it too. */
const openDay = (page: Page, day: string) =>
  page.getByRole("group", { name: "Día", exact: true }).getByRole("link", { name: new RegExp(`^${day} `) }).click();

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
  const block = page.getByRole("region", { name: "Clases de 09:00 a 11:00" });
  await expect(block).toContainText("Prueba Coach");
  await expect(row(page, name)).toContainText("Nivel 5 · 0 deportistas");
  await screenshot(page, "dia");
  await expectNoAxeViolations(page);

  // Edit: move it to Sunday
  await page.getByRole("link", { name: `Editar ${name}` }).click();
  await expect(field(page, "Nombre del grupo")).toHaveValue(name);
  await form(page).getByRole("button", { name: "Sábado" }).click();
  await setDay(page, "Domingo", "10:00", "12:00");
  await page.getByRole("button", { name: "Guardar grupo" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=7$`));
  await expect(page.getByRole("region", { name: "Clases de 10:00 a 12:00" })).toContainText(name);
  await openDay(page, "Sábado");
  await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=6$`));
  await expect(row(page, name)).toHaveCount(0);

  // Delete, with the athletes who lose the class
  const client = serviceClient();
  const group = await client.from("groups").select("id").eq("name", name).single();
  if (group.error) throw new Error(`groups: ${group.error.message}`);
  const member = await client
    .from("athlete_group_memberships")
    .insert({ athlete_id: accounts.athlete.id, group_id: group.data.id, from_date: "2026-01-01" });
  if (member.error) throw new Error(`athlete_group_memberships: ${member.error.message}`);
  await openDay(page, "Domingo");
  await page.getByRole("link", { name: `Editar ${name}` }).click();
  await page.getByRole("button", { name: "Borrar grupo" }).click();
  const dialog = page.getByRole("alertdialog", { name: `¿Borrar el grupo ${name}?` });
  await expect(dialog).toContainText("Hay 1 deportista en este grupo.");
  await screenshot(page, "borrar");
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Borrar grupo" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));

  const { count } = await client
    .from("groups")
    .select("id", { count: "exact", head: true })
    .eq("name", name);
  expect(count).toBe(0);
});

test("one coach leads several levels at the same time, shown together (L65)", async ({ page }) => {
  await loginAsAdmin(page);
  const names = [`Juntos A ${suffix}`, `Juntos B ${suffix}`];
  for (const name of names) {
    await page.goto(NEW);
    await fillGroup(page, name);
    await setDay(page, "Domingo", "15:30", "17:30");
    await expect(page.getByText(/Choque/)).toHaveCount(0);
    await page.getByRole("button", { name: "Guardar grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=7$`));
  }

  const block = page.getByRole("region", { name: "Clases de 15:30 a 17:30" });
  await expect(block).toHaveCount(1);
  for (const name of names) await expect(block).toContainText(name);
  await expect(page.getByText(/Choque/)).toHaveCount(0);
  await expectNoAxeViolations(page);

  // The week calendar is the desktop component; smaller screens keep the day view.
  const week = page.getByRole("region", { name: "Semana" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const name of names) await expect(week.getByText(name)).toBeVisible();
  await screenshot(page, "semana-1440");
  await expectNoAxeViolations(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(week).toBeHidden();
  await screenshot(page, "dia-390");
  await expectNoAxeViolations(page);
});

test("one group with several levels: one timetable, and each athlete buys only of her level (L84)", async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  const client = serviceClient();
  // The levels whose packages other specs create too: nobody else is sent to choose a plan.
  const athletes = await Promise.all(
    [4, 5].map(async (level) => ({
      level,
      account: await createAthleteWithoutPlan(client, { username: `e2egrplevel${level}${suffix}`, level }),
      pkg: await createPackage(client, { modality: "competitive", level, priceCop: 100_000 + level }),
    })),
  );
  const name = `Varios niveles ${suffix}`;
  try {
    // Created once, with its levels together
    await loginAsAdmin(page);
    await page.goto(NEW);
    await fillGroup(page, name, ["Nivel 5", "Recreativo", "Nivel 3", "Nivel 4"]);
    await setDay(page, "Domingo", "14:00", "15:00");
    await expect(form(page).getByRole("list", { name: "Niveles agregados" }).getByRole("listitem")).toHaveText([
      "Nivel 3", "Nivel 4", "Nivel 5", "Recreativo",
    ]);
    await screenshot(page, "varios-niveles");
    // The menu offers only the levels left, and works from the keyboard
    await levelMenu(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem")).toHaveText(["Prenivel", "Nivel 1", "Nivel 2"]);
    await screenshot(page, "varios-niveles-menu");
    await expectNoAxeViolations(page);
    await page.keyboard.press("Enter");
    await expect(removeLevel(page, "Prenivel")).toBeVisible();
    await expect(levelMenu(page)).toBeFocused();
    await removeLevel(page, "Prenivel").press("Enter");
    await expect(removeLevel(page, "Nivel 3")).toBeFocused();
    await expect(form(page).getByRole("status")).toHaveText("Prenivel quitado.");
    await expectNoAxeViolations(page);
    await page.getByRole("button", { name: "Guardar grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=7$`));
    await expect(row(page, name)).toContainText("Niveles 3 a 5, Recreativo · 0 deportistas");
    const group = await client.from("groups").select("id, levels, recreational").eq("name", name).single();
    expect(group.data).toMatchObject({ levels: [3, 4, 5], recreational: true });

    for (const { level, account, pkg } of athletes) {
      // The same group is offered to both levels
      await page.goto(`/admin/deportistas/${account.id}?tab=plan`);
      await page.getByRole("link", { name: `Asignar grupo de Nivel ${level} · Gimnasia artística` }).click();
      await field(page, "Grupo").selectOption(group.data!.id);
      await page.getByRole("button", { name: "Guardar grupo" }).click();
      await expect(page.getByRole("region", { name: "Plan y nivel" })).toContainText(name);

      const context = await browser.newContext({ locale: "es-CO", extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
      const own = await context.newPage();
      await fakePush(own, { permission: "denied" });
      await login(own, account);
      await expect(own).toHaveURL(/\/bienvenida\/plan$/);
      for (const other of athletes) {
        await expect(own.getByRole("radio", { name: other.pkg.name, exact: true })).toHaveCount(other.pkg === pkg ? 1 : 0);
      }
      await own.getByText(pkg.name, { exact: true }).click();
      await own.getByRole("button", { name: "Continuar" }).click();
      await expect(own).toHaveURL(/\/deportista$/);
      await own.goto("/deportista/clases");
      await expect(own.getByRole("listitem").filter({ hasText: name })).toContainText("Domingo · 14:00 a 15:00");
      await screenshot(own, `varios-niveles-deportista-${level}`);
      await context.close();
    }

    // A level with athletes does not leave the group
    await page.goto(`${LIST}/${group.data!.id}`);
    await removeLevel(page, "Nivel 4").click();
    await page.getByRole("button", { name: "Guardar grupo" }).click();
    await expect(form(page).getByRole("alert")).toHaveText(
      "En este grupo hay 1 deportista de Nivel 4. Pásala a otro grupo antes de quitar ese nivel.",
    );
    await expectNoAxeViolations(page);
    await addLevel(page, "Nivel 4");
    await removeLevel(page, "Nivel 3").click();
    await page.getByRole("button", { name: "Guardar grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}\\?dia=7$`));
    await expect(row(page, name)).toContainText("Niveles 4 y 5, Recreativo · 2 deportistas");
  } finally {
    await cleanup(client, athletes.map(({ account }) => account));
    await deletePackages(client, athletes.map(({ pkg }) => pkg));
  }
});

test("Porras asks no level", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await field(page, "Disciplina").selectOption({ label: "Porras" });
  await expect(levelMenu(page)).toHaveCount(0);
  await screenshot(page, "porras");
  await expectNoAxeViolations(page);
});

test("the coach and the athlete see their own classes", async ({ page }) => {
  const client = serviceClient();
  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const name = `Agenda ${suffix}`;
  const group = await client
    .from("groups")
    .insert({
      name,
      discipline_id: discipline.data.id,
      levels: [3],
      coach_id: accounts.coach.id,
    })
    .select("id")
    .single();
  if (group.error) throw new Error(`groups: ${group.error.message}`);
  const slot = await client
    .from("schedules")
    .insert({ group_id: group.data.id, weekday: 6, starts_at: "10:00", ends_at: "12:00" });
  if (slot.error) throw new Error(`schedules: ${slot.error.message}`);
  const member = await client
    .from("athlete_group_memberships")
    .insert({ athlete_id: accounts.athlete.id, group_id: group.data.id, from_date: "2026-01-01" });
  if (member.error) throw new Error(`athlete_group_memberships: ${member.error.message}`);

  await login(page, accounts.coach);
  await expect(page).toHaveURL(/\/entrenador$/);
  await page.getByRole("link", { name: "Agenda", exact: true }).first().click();
  await expect(page).toHaveURL(/\/entrenador\/agenda$/);
  await openDay(page, "Sábado");
  await expect(row(page, name)).toContainText("Nivel 3 · 1 deportista");
  await expect(page.getByRole("link", { name: /^Editar/ })).toHaveCount(0);
  await screenshot(page, "agenda");
  await expectNoAxeViolations(page);

  await page.context().clearCookies();
  await login(page, accounts.athlete);
  await expect(page).toHaveURL(/\/deportista$/);
  await page.getByRole("link", { name: "Mis clases", exact: true }).first().click();
  await expect(page).toHaveURL(/\/deportista\/clases$/);
  await expect(page.getByRole("listitem").filter({ hasText: name })).toContainText("Sábado · 10:00 a 12:00");
  await screenshot(page, "mis-clases");
  await expectNoAxeViolations(page);

  // One more day: she is told, and the notice leads back here (ADR-0039).
  const sunday = await client
    .from("schedules")
    .insert({ group_id: group.data.id, weekday: 7, starts_at: "10:00", ends_at: "12:00" });
  if (sunday.error) throw new Error(`schedules: ${sunday.error.message}`);
  await page.goto("/deportista/notificaciones");
  const notice = page
    .getByRole("region", { name: "Notificaciones", exact: true })
    .getByRole("listitem")
    .filter({ hasText: name });
  await expect(notice).toContainText("Cambió el horario de tu grupo");
  await expect(notice).toContainText(`${name} · Sábado y domingo de 10:00 a 12:00 · Antes: sábado de 10:00 a 12:00`);
  await expectNoAxeViolations(page);
  await notice.getByRole("link").click();
  await expect(page).toHaveURL(/\/deportista\/clases$/);
});

test("the form lists what is missing and stays on the page", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(NEW);
  await page.getByRole("button", { name: "Guardar grupo" }).click();
  await expect(page.getByRole("link", { name: "Días: Elige al menos un día." })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${NEW}$`));
  await screenshot(page, "errores");
  await expectAlignedFields(page);
  // The seven days fill their bar: the same margin on both sides.
  const days = page.getByRole("group", { name: "Días" });
  const [bar, first, last] = await Promise.all([
    days.boundingBox(),
    days.getByRole("button", { name: "Lunes" }).boundingBox(),
    days.getByRole("button", { name: "Domingo" }).boundingBox(),
  ]);
  const before = first!.x - bar!.x;
  const after = bar!.x + bar!.width - (last!.x + last!.width);
  expect(Math.abs(before - after)).toBeLessThanOrEqual(1);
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

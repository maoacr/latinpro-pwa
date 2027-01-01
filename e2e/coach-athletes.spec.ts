import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { createClassToday, rename } from "./support/attendance";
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
 * The athletes of a coach (ADR-0036) against a LOCAL Supabase: the emergency call and the
 * health alert from the list, the profile, what a coach can never open, and that the health
 * data stays in no cache of the device. axe (WCAG 2.2 AA) on each screen.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/entrenador/deportistas";
const ALLERGY = "Penicilina, con reacción en la piel";
const INJURY = "Esguince de tobillo derecho";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

type Person = "coach" | "other" | "sofia" | "mateo" | "luna";
let accounts: Record<Person, TestAccount>;
let groupName: string;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  const account = (person: Person, role: TestAccount["role"]) =>
    createAccount(client, { username: `e2emias${person}${suffix}`, role });
  accounts = {
    coach: await account("coach", "coach"),
    other: await account("other", "coach"),
    sofia: await account("sofia", "athlete"),
    mateo: await account("mateo", "athlete"),
    luna: await account("luna", "athlete"),
  };
  await rename(client, accounts.sofia, "Sofía", "Ramírez");
  await rename(client, accounts.mateo, "Mateo", "Gómez");
  await rename(client, accounts.luna, "Luna", "Ortiz");

  const personal = await client
    .from("personal_data")
    .update({ emergency_phone: "3001234567" })
    .eq("profile_id", accounts.sofia.id);
  if (personal.error) throw new Error(`personal_data: ${personal.error.message}`);
  const health = await client
    .from("health_data")
    .upsert([accounts.sofia, accounts.luna].map(({ id }) => ({
      profile_id: id,
      allergies: ALLERGY,
      eps: "Sanitas",
      injuries: [{ name: INJURY, date: "2024-03" }, { name: "Fractura de muñeca", date: "2020" }],
    })));
  if (health.error) throw new Error(`health_data: ${health.error.message}`);

  groupName = `Mías ${suffix}`;
  const hours = { startsAt: "06:00", endsAt: "07:00" };
  await createClassToday(client, { name: groupName, coach: accounts.coach, athletes: [accounts.sofia, accounts.mateo], ...hours });
  await createClassToday(client, { name: `Otras ${suffix}`, coach: accounts.other, athletes: [accounts.luna], ...hours });
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().in("coach_id", [accounts.coach.id, accounts.other.id]);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await cleanup(client, Object.values(accounts));
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(accounts.coach.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(accounts.coach.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/entrenador$/);
}

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in: wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

async function screenshot(page: Page, name: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-coach-athletes-impl-${name}.png`, fullPage: true });
}

/** Whether any cache of the browser holds this text. */
const cached = (page: Page, text: string) =>
  page.evaluate(async (needle) => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if ((await (await cache.match(request))!.text()).includes(needle)) return true;
      }
    }
    return false;
  }, text);

for (const [device, viewport] of [
  ["phone", { width: 390, height: 844 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`${device}: from the menu to the emergency call and the health of her athlete`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await login(page);
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Deportistas" })
      .click();
    await expect(page).toHaveURL(new RegExp(`${LIST}$`));
    const list = page.getByRole("region", { name: "Lista de deportistas" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("link", { name: "Llamar al contacto de emergencia de Sofía Ramírez" })).toHaveAttribute(
      "href",
      "tel:+573001234567",
    );
    const sofia = list.getByRole("link", { name: /^Sofía Ramírez/ });
    await expect(sofia).toContainText("Alerta de salud");
    await expect(page.getByText(ALLERGY)).toHaveCount(0);
    await expectNoAxeViolations(page);
    await screenshot(page, `lista-${device}`);

    await page.getByRole("searchbox", { name: "Buscar deportista" }).fill("sofia");
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(page).toHaveURL(new RegExp(`${LIST}$`));

    await sofia.click();
    await expect(page.getByRole("heading", { level: 1, name: "Perfil" })).toBeVisible();
    // In an accident nobody scrolls: the call is on the first screen.
    await expect(page.getByRole("link", { name: "Llamar al contacto de emergencia" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(ALLERGY)).toBeVisible();
    // When each injury was and how long ago, as she remembers it (L104).
    const health = page.getByRole("region", { name: "Información de salud" });
    await expect(health.getByText(/^marzo de 2024 · hace \d+ años?/)).toBeVisible();
    await expect(health.getByText(/^2020 · hace unos \d+ años$/)).toBeVisible();
    // By role: Next.js keeps "Inicio", with the same group, hidden in the page.
    const group = page.getByRole("region", { name: "Grupo y asistencia" });
    await expect(group).toContainText(groupName);
    await expect(group).toContainText("Asistencia de este mes");
    await expect(page.getByText(accounts.sofia.password)).toHaveCount(0);
    await expectNoAxeViolations(page);
    await screenshot(page, `ficha-${device}`);

    await page.getByRole("main").getByRole("link", { name: "Asistencia", exact: true }).click();
    await expect(page.getByRole("region", { name: "Clases del mes" })).toContainText(groupName);
    await expect(page.getByRole("button", { name: /^(Marcar|Corregir)/ })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });
}

test("the athlete of another coach does not exist for her", async ({ page }) => {
  await login(page);
  for (const id of [accounts.luna.id, "00000000-0000-4000-8000-000000000000", "nadie"]) {
    await page.goto(`${LIST}/${id}`);
    await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
    await expect(page.getByText("Luna")).toHaveCount(0);
  }
  await expect(page.getByRole("link", { name: "Ir al inicio" })).toHaveAttribute("href", "/entrenador");
});

test("the health data stays in no cache, and signing out leaves nothing behind", async ({ page }) => {
  await login(page);
  const response = await page.goto(`${LIST}/${accounts.sofia.id}`);
  expect(response!.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByText(ALLERGY)).toBeVisible();
  // The worker keeps its page now, as it does for "Asistencia".
  await expect
    .poll(() => page.evaluate(async () => Boolean(await caches.match("/entrenador/asistencia"))), { timeout: 15_000 })
    .toBe(true);
  expect(await cached(page, "Penicilina")).toBe(false);
  expect(await cached(page, INJURY)).toBe(false);

  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  // "Back" on a shared phone: neither what the browser keeps nor what the app does.
  await page.goBack();
  await expect(page.getByText(ALLERGY)).toBeHidden();
  await page.reload();
  await expect(page.getByLabel("Usuario", { exact: true })).toBeVisible();
});

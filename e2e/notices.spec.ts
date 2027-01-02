import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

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
import { devicesOf, fakePush } from "./support/notices";

/*
 * Notices of the three roles (ADR-0039) against a LOCAL Supabase (skipped when the local env is
 * not set, see support/local-supabase.ts): the notification center and its bell, turning the
 * phone on and off, the last step of the first login, and the reminders of the admin. With axe
 * (WCAG 2.2 AA) on a phone, a tablet and a computer. The app needs the keys of the sender: CI
 * makes throwaway ones. Set E2E_SCREENSHOT_DIR to save the implementation screenshots.
 *
 * The class is three weeks ahead, in an hour no other spec uses.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
const FRIDAY = addDays(mondayOf(bogotaDate(new Date())), 25);
const DEVICE = "Notificaciones en este dispositivo";
const EVERY_DAYS = "payment_reminder_every_days";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia" | "laura", TestAccount>;
let groupName: string;

const must = <T>({ data, error }: { data: T; error: { message: string } | null }, what: string): NonNullable<T> => {
  if (error || !data) throw new Error(`${what}: ${error?.message}`);
  return data;
};

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  groupName = `Avisos ${suffix}`;
  accounts = {
    admin: await createAccount(client, { username: `e2enoticeadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2enoticecoach${suffix}`, role: "coach" }),
    sofia: await createAccount(client, { username: `e2enoticesofia${suffix}`, role: "athlete" }),
    laura: await createAccount(client, { username: `e2enoticelaura${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.sofia, "Sofía", `Avisos${suffix}`);
  await enrollAthlete(client, accounts.sofia.id, { modality: "recreational", level: null });

  const discipline = must(await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single(), "disciplines");
  const group = must(
    await client
      .from("groups")
      .insert({ name: groupName, discipline_id: discipline.id, recreational: true, coach_id: accounts.coach.id })
      .select("id")
      .single(),
    "groups",
  );
  must(
    await client
      .from("schedules")
      .insert({ group_id: group.id, weekday: 5, starts_at: "14:20", ends_at: "15:20" })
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
  // The triggers write the notices; the payment is one more, to have two.
  must(
    await client
      .from("cancelled_group_classes")
      .insert({
        group_id: group.id, class_date: FRIDAY, starts_at: "14:20", ends_at: "15:20", reason: "Mantenimiento", makeup: true,
      })
      .select("id"),
    "cancelled_group_classes",
  );
  must(
    await client
      .from("notices")
      .insert({
        profile_id: accounts.sofia.id, kind: "payment_due", data: { periods: ["2026-12-01"] }, event_key: `e2e:${suffix}`,
      })
      .select("id"),
    "notices",
  );
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  await client.from("settings").update({ value: 2 }).eq("key", EVERY_DAYS);
  await cleanup(client, [accounts.sofia, accounts.laura]);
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

async function expectGoodAtEverySize(page: Page, name: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await expect(page).toHaveTitle(/\S/);
    expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/latinpro-notices-impl-${name}-${size.width}.png`, fullPage: true });
  }
}

const bell = (page: Page) => page.getByRole("banner").getByRole("link", { name: /^Notificaciones/ });

test("the athlete reads her notices and turns her phone on and off", async ({ page }) => {
  const client = serviceClient();
  await fakePush(page, { permission: "default" });
  await login(page, accounts.sofia, /\/deportista$/);

  await expect(bell(page)).toHaveAccessibleName("Notificaciones, 2 sin leer");
  await page.getByRole("link", { name: "Activa las notificaciones para recibir avisos de tus clases y pagos." }).click();
  await expect(page).toHaveURL(/\/deportista\/notificaciones$/);
  await expect(page.getByRole("heading", { level: 1, name: "Notificaciones" })).toBeVisible();

  const list = page.getByRole("region", { name: "Notificaciones", exact: true });
  const cancelled = list.getByRole("listitem").filter({ hasText: "Clase cancelada" });
  await expect(cancelled).toContainText(`${groupName} · ${longDay(FRIDAY)}, 14:20 · Mantenimiento · Por reponer`);
  await expect(list.getByText("Nueva")).toHaveCount(2);
  await expectGoodAtEverySize(page, "deportista");

  const phone = page.getByRole("switch", { name: DEVICE });
  await phone.click();
  await expect(phone).toBeChecked();
  await expect.poll(() => devicesOf(client, accounts.sofia.id)).toBe(1);

  await cancelled.getByRole("link").click();
  await expect(page).toHaveURL(/\/deportista$/);
  await expect(bell(page)).toHaveAccessibleName("Notificaciones, 1 sin leer");
  await expect(page.getByRole("note")).toHaveCount(0);

  await bell(page).click();
  await page.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expect(list.getByText("Nueva")).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName("Notificaciones");

  await phone.click();
  await expect(phone).not.toBeChecked();
  await expect.poll(() => devicesOf(client, accounts.sofia.id)).toBe(0);
});

test("the last step of the first login offers the notices, and she can go on", async ({ page }) => {
  await fakePush(page, { permission: "default" });
  await login(page, accounts.laura, /\/deportista$/);
  await page.goto("/bienvenida/avisos");
  await expect(page.getByRole("heading", { level: 1, name: "Recibe los avisos" })).toBeVisible();
  await expectGoodAtEverySize(page, "primer-ingreso");
  await page.getByRole("button", { name: "Activar notificaciones" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Notificaciones activadas" })).toBeFocused();
  await expect.poll(() => devicesOf(serviceClient(), accounts.laura.id)).toBe(1);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/deportista$/);
});

test("the open app is told at once, without the notices of the phone", async ({ page }) => {
  await login(page, accounts.laura, /\/deportista$/);
  const message = page.getByRole("region", { name: "Aviso nuevo" });
  await expect(bell(page)).toHaveAccessibleName("Notificaciones");
  await expect(message).toHaveCount(0);

  must(
    await serviceClient()
      .from("notices")
      .insert({
        profile_id: accounts.laura.id, kind: "payment_confirmed", event_key: "e2e:live",
        data: { paymentId: crypto.randomUUID(), period: "2026-12-01" },
      })
      .select("id"),
    "notices",
  );
  await expect(message).toContainText("La academia confirmó tu pago de diciembre", { timeout: 10_000 });
  await expect(bell(page)).toHaveAccessibleName("Notificaciones, 1 sin leer");
  await expectGoodAtEverySize(page, "mensaje");

  // It waits for her on any screen, and is put away with the keyboard.
  await page.getByRole("link", { name: "Pagos", exact: true }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/deportista\/pagos$/);
  await page.getByRole("button", { name: "Cerrar el aviso: Pago confirmado" }).press("Enter");
  await expect(message).toHaveCount(0);
  await expect(bell(page)).toHaveAccessibleName("Notificaciones");
  await expect(bell(page)).toBeFocused();
  await page.reload();
  await expect(bell(page)).toHaveAccessibleName("Notificaciones");
  await expect(message).toHaveCount(0);
});

test("a no is respected and explained", async ({ page }) => {
  await fakePush(page, { permission: "default", answer: "denied" });
  await login(page, accounts.laura, /\/deportista$/);
  await page.goto("/bienvenida/avisos");
  await page.getByRole("button", { name: "Activar notificaciones" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Notificaciones desactivadas" })).toBeVisible();
  await page.getByRole("button", { name: "Ver cómo activarlas" }).click();
  await expectGoodAtEverySize(page, "denegadas");
  await page.getByRole("button", { name: "Continuar sin notificaciones" }).click();
  await expect(page).toHaveURL(/\/deportista$/);
  await expect(page.getByRole("note")).toHaveCount(0);
});

test("the coach has hers, without the payments of anyone", async ({ page }) => {
  await login(page, accounts.coach, /\/entrenador$/);
  await bell(page).click();
  await expect(page).toHaveURL(/\/entrenador\/notificaciones$/);
  const rows = page.getByRole("region", { name: "Notificaciones", exact: true }).getByRole("listitem");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Clase cancelada");
  await expectGoodAtEverySize(page, "entrenador");
});

test("the admin chooses when the reminders go out and sees the ones sent", async ({ page }) => {
  await login(page, accounts.admin, /\/admin$/);
  await page.goto("/admin/configuracion");
  const often = page.getByLabel("Pago pendiente");
  await expect(often).toHaveValue("2");
  await expectGoodAtEverySize(page, "configuracion");
  await often.selectOption({ label: "Cada 3 días" });
  await page.getByRole("button", { name: "Guardar recordatorios" }).click();
  await expect(page.getByText("Recordatorios guardados.")).toBeVisible();
  await page.reload();
  await expect(often).toHaveValue("3");

  await page.getByRole("link", { name: "Ver los enviados" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Recordatorios" })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Recordatorios enviados" }).getByRole("listitem").filter({ hasText: "Pago de diciembre · Sofía" }).first(),
  ).toBeVisible();
  await expectGoodAtEverySize(page, "recordatorios");
  await page.getByRole("link", { name: "Clase", exact: true }).click();
  await expect(page).toHaveURL(/recordatorios\?tipo=clase$/);
});

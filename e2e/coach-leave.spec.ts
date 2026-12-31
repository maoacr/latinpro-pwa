import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { auditActions, bogotaDate, letterSuffix } from "./support/athletes";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { giveCredits, storedClasses } from "./support/personalized";

/*
 * A coach who leaves (L80) against a LOCAL Supabase: "Dar de baja" with a reason, the new
 * coach of her group and the booked class that is lost; "Reactivar"; and "Eliminar", only
 * without history. axe (WCAG 2.2 AA) on each screen.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/entrenadores";

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

type Person = "admin" | "leaves" | "stays" | "mistake" | "athlete";
let accounts: Record<Person, TestAccount>;
const names: Record<"leaves" | "stays" | "mistake", string> = { leaves: "", stays: "", mistake: "" };
const groupName = `Baja ${letterSuffix()}`;
let groupId: string;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  const account = (person: Person, role: TestAccount["role"]) =>
    createAccount(client, { username: `e2ebaja${person}${suffix}`, role });
  accounts = {
    admin: await account("admin", "admin"),
    leaves: await account("leaves", "coach"),
    stays: await account("stays", "coach"),
    mistake: await account("mistake", "coach"),
    athlete: await account("athlete", "athlete"),
  };
  for (const person of ["leaves", "stays", "mistake"] as const) {
    const surname = `Coach${letterSuffix()}`;
    names[person] = `Prueba ${surname}`;
    const named = await client.from("profiles").update({ first_surname: surname }).eq("id", accounts[person].id);
    if (named.error) throw new Error(`profiles: ${named.error.message}`);
  }

  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const group = await client
    .from("groups")
    .insert({ name: groupName, discipline_id: discipline.data.id, modality: "competitive", level: 5, coach_id: accounts.leaves.id })
    .select("id")
    .single();
  if (group.error) throw new Error(`groups: ${group.error.message}`);
  groupId = group.data.id;
  const slot = await client.from("schedules").insert({ group_id: groupId, weekday: 7, starts_at: "18:15", ends_at: "19:15" });
  if (slot.error) throw new Error(`schedules: ${slot.error.message}`);
  // A booked class, with the credit it holds.
  const classDate = bogotaDate(7);
  const period = `${classDate.slice(0, 7)}-01`;
  await giveCredits(client, accounts.athlete, period, 1);
  const booked = await client
    .from("personalized_classes")
    .insert({ athlete_id: accounts.athlete.id, coach_id: accounts.leaves.id, class_date: classDate, starts_at: "10:00", ends_at: "11:00" })
    .select("id")
    .single();
  if (booked.error) throw new Error(`personalized_classes: ${booked.error.message}`);
  const held = await client
    .from("personalized_credit_entries")
    .insert({ athlete_id: accounts.athlete.id, period, kind: "scheduled", quantity: 1, class_session_id: booked.data.id });
  if (held.error) throw new Error(`personalized_credit_entries: ${held.error.message}`);
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  // Groups and classes keep their coach from being deleted; the classes go with the athlete.
  if (groupId) await client.from("groups").delete().eq("id", groupId);
  const { athlete, ...rest } = accounts;
  await cleanup(client, [athlete, ...Object.values(rest)]);
});

test.beforeEach(async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function login(page: Page, { username, password }: TestAccount) {
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function loginAsAdmin(page: Page) {
  await login(page, accounts.admin);
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectNoAxeViolations(page: Page) {
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const rowIn = (page: Page, list: string, name: string) =>
  page.getByRole("region", { name: list }).getByRole("listitem").filter({ hasText: name });

test("a coach leaves with a reason, her group changes hands, and she comes back", async ({ page, browser }) => {
  await loginAsAdmin(page);
  await page.goto(`${LIST}/${accounts.leaves.id}`);
  await expect(page.getByText("No se puede eliminar, porque ya tiene clases")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Eliminar/ })).toHaveCount(0);
  await expectNoAxeViolations(page);

  await page.getByRole("link", { name: `Dar de baja a ${names.leaves}` }).click();
  await expect(page).toHaveURL(/\/baja$/);
  await expect(page.getByText("Tiene 1 grupo asignado. Elige quién sigue con él.")).toBeVisible();
  await expectNoAxeViolations(page);

  const submit = page.getByRole("form", { name: "Dar de baja" }).getByRole("button", { name: "Dar de baja" });
  await submit.click();
  await expect(page.getByRole("alert").filter({ hasText: "Revisa los campos marcados:" })).toBeFocused();
  await expectNoAxeViolations(page);

  await page.getByLabel("Motivo", { exact: true }).selectOption("city_change");
  await page.getByLabel(`Quién sigue con ${groupName}`).selectOption(accounts.stays.id);
  await submit.click();
  const dialog = page.getByRole("alertdialog", { name: "Este cambio afecta clases" });
  await expect(dialog.getByRole("region", { name: "Personalizadas que se cancelan" }).getByRole("listitem")).toHaveCount(1);
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Confirmar cambio" }).click();

  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(rowIn(page, "Dados de baja", names.leaves)).toContainText("Motivo: Cambio de ciudad");
  await expect(rowIn(page, "Lista de entrenadores", names.leaves)).toHaveCount(0);
  await expect(rowIn(page, "Lista de entrenadores", names.stays)).toContainText("1 grupo");
  await expectNoAxeViolations(page);
  expect(await storedClasses(serviceClient(), accounts.athlete)).toMatchObject([
    { status: "cancelled", cancel_reason: "El entrenador ya no está disponible" },
  ]);

  const context = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  const coachPage = await context.newPage();
  await login(coachPage, accounts.leaves);
  await expect(coachPage.getByRole("alert").filter({ hasText: /\S/ })).toBeVisible();
  await expect(coachPage).toHaveURL(/\/login/);

  await rowIn(page, "Dados de baja", names.leaves).getByRole("link", { name: /Editar/ }).click();
  await page.getByRole("link", { name: `Reactivar a ${names.leaves}` }).click();
  await expect(page).toHaveURL(/\/reactivar$/);
  await expect(page.getByRole("region", { name: "Estado actual" })).toContainText("Cambio de ciudad");
  await expectNoAxeViolations(page);
  await page.getByRole("button", { name: "Reactivar" }).click();
  await expect(page.getByRole("link", { name: `Dar de baja a ${names.leaves}` })).toBeVisible();

  await login(coachPage, accounts.leaves);
  await expect(coachPage).toHaveURL(/\/entrenador$/);
  await context.close();
  expect(await auditActions(serviceClient(), accounts.leaves.id)).toEqual(["coach.retired", "coach.reactivated"]);
});

test("a coach created by mistake is deleted for good", async ({ page }) => {
  await loginAsAdmin(page);
  await page.goto(`${LIST}/${accounts.mistake.id}`);
  await page.getByRole("button", { name: `Eliminar a ${names.mistake}` }).click();
  const dialog = page.getByRole("alertdialog", { name: `¿Eliminar a ${names.mistake}?` });
  await expect(dialog).toBeVisible();
  await expectNoAxeViolations(page);
  await dialog.getByRole("button", { name: "Cancelar" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: `Eliminar a ${names.mistake}` }).click();
  await dialog.getByRole("button", { name: "Eliminar entrenador" }).click();
  await expect(page).toHaveURL(new RegExp(`${LIST}$`));
  await expect(page.getByText("Entrenador eliminado")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: names.mistake })).toHaveCount(0);

  const { data } = await serviceClient().auth.admin.getUserById(accounts.mistake.id);
  expect(data.user).toBeNull();
  expect(await auditActions(serviceClient(), accounts.mistake.id)).toEqual(["coach.deleted"]);
});

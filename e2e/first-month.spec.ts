import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { cleanupDocuments, findByDocument, letterSuffix, randomDocument } from "./support/athletes";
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
import {
  type TestPackage,
  bogotaDay,
  bogotaMonth,
  cop,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  paymentDueEndDay,
  spanishMonth,
} from "./support/plans";

/*
 * First month of an athlete who joins after the due days (P5 / S5; ADR-0037 L59, L64) against
 * a LOCAL Supabase: the admin sets her group, she sees and gets the charge of the classes
 * left, and the admin adjusts it. The group trains every day, so there is always a class
 * left. On the due days there is no first-month charge: she pays the full package (L58).
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LEVEL = 4;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const accounts: TestAccount[] = [];
const documents: Array<{ docType: "TI"; docNumber: string }> = [];
let admin: TestAccount;
let coach: TestAccount;
let pkg: TestPackage;
let group: { id: string; name: string };

test.beforeAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  const suffix = runSuffix();
  admin = await createAccount(client, { username: `e2efirstadm${suffix}`, role: "admin" });
  coach = await createAccount(client, { username: `e2efirstcoach${suffix}`, role: "coach" });
  accounts.push(admin, coach);
  pkg = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 180000 });

  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const name = `Diario E2E ${suffix}`;
  const created = await client
    .from("groups")
    .insert({ name, discipline_id: discipline.data.id, modality: "competitive", level: LEVEL, coach_id: coach.id })
    .select("id")
    .single();
  if (created.error) throw new Error(`groups: ${created.error.message}`);
  group = { id: created.data.id as string, name };
  const slots = await client
    .from("schedules")
    .insert(
      [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ group_id: group.id, weekday, starts_at: "06:00", ends_at: "07:00" })),
    );
  if (slots.error) throw new Error(`schedules: ${slots.error.message}`);
});

test.afterAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  await cleanupDocuments(client, documents);
  if (group) await client.from("groups").delete().eq("id", group.id);
  if (accounts.length) await cleanup(client, accounts);
  if (pkg) await deletePackages(client, [pkg]);
});

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  // Goes past the last, optional step: the notices of the phone (e2e/notices.spec.ts).
  await fakePush(page, { permission: "denied" });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

async function expectNoAxeViolations(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-first-month-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Days left in the month, today included: one class a day. */
function classesLeft(): number {
  const [year, month] = bogotaMonth().split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate() - bogotaDay() + 1;
}

/** "Vence el 3 de enero": 5 days from today in Bogotá (L64). */
function dueLabel(): string {
  const [year, month] = bogotaMonth().split("-").map(Number);
  const due = new Date(Date.UTC(year, month - 1, bogotaDay() + 5));
  return `Vence el ${due.getUTCDate()} de ${spanishMonth(due.toISOString().slice(0, 10))}`;
}

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

test("the admin sets the group while creating the athlete", async ({ page }) => {
  await login(page, admin);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/deportistas/nueva");
  const docNumber = randomDocument();
  documents.push({ docType: "TI", docNumber });
  await field(page, "Primer nombre").fill(`Prueba${letterSuffix()}`);
  await field(page, "Primer apellido").fill(`Grupo${letterSuffix()}`);
  await field(page, "Número de documento").fill(docNumber);
  await field(page, "Disciplina").selectOption({ label: "Gimnasia artística" });
  await field(page, "Modalidad").selectOption("competitive");
  await expect(field(page, "Grupo")).toHaveCount(0);
  await field(page, "Nivel").selectOption(String(LEVEL));
  await expect(field(page, "Grupo")).toHaveAccessibleDescription(/^Sin grupo/);
  await field(page, "Grupo").selectOption(group.id);
  await expectNoAxeViolations(page, "crear-con-grupo");
  await page.getByRole("button", { name: "Crear deportista" }).click();
  await expect(page.getByRole("heading", { name: "Deportista creada" })).toBeFocused();

  const client = serviceClient();
  const stored = await findByDocument(client, "TI", docNumber);
  const { data } = await client
    .from("athlete_group_memberships")
    .select("group_id, to_date, created_by")
    .eq("athlete_id", stored?.id ?? "");
  expect(data).toEqual([{ group_id: group.id, to_date: null, created_by: admin.id }]);
});

test("she pays the classes left this month, or the package on the due days, and the admin adjusts the charge", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const client = serviceClient();
  const onDueDays = bogotaDay() <= (await paymentDueEndDay(client));

  const athlete = await createAthleteWithoutPlan(client, { username: `e2efirstath${runSuffix()}`, level: LEVEL });
  accounts.push(athlete);
  const month = spanishMonth(bogotaMonth());
  const nextMonth = spanishMonth(bogotaMonth(1));
  const classes = classesLeft();
  const label = `${classes} ${classes === 1 ? "clase" : "clases"} de ${month}`;
  const amount = Math.round((pkg.priceCop * classes) / pkg.classesPerMonth);

  // The admin assigns the group from the profile.
  await login(page, admin);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(`/admin/deportistas/${athlete.id}?tab=plan`);
  await page.getByRole("link", { name: `Asignar grupo de Nivel ${LEVEL} · Gimnasia artística` }).click();
  await expect(page.getByRole("main").getByRole("heading", { name: "Grupo" })).toBeVisible();
  await page.locator("form:visible").getByLabel("Grupo", { exact: true }).selectOption(group.id);
  await expectNoAxeViolations(page, "asignar-grupo");
  await page.getByRole("button", { name: "Guardar grupo" }).click();
  await expect(page.getByText("Grupo guardado")).toBeVisible();
  await expect(page.getByRole("region", { name: "Plan y nivel" })).toContainText(group.name);

  // The athlete sees what she pays now before choosing, and then in Mi plan and Pagos.
  const context = await browser.newContext({ locale: "es-CO" });
  const own = await context.newPage();
  await login(own, athlete);
  await expect(own).toHaveURL(/\/bienvenida\/plan$/);
  await own.getByText(pkg.name, { exact: true }).click();
  if (onDueDays) {
    await expect(own.getByTestId("plan-total")).toHaveText(cop(pkg.priceCop));
    await expect(own.getByTestId("plan-first-month")).toHaveCount(0);
    await own.getByRole("button", { name: "Continuar" }).click();
    await expect(own).toHaveURL(/\/deportista$/);
    await own.goto(`/deportista/pagos/${bogotaMonth().slice(0, 7)}`);
    await expect(own.getByText(cop(pkg.priceCop)).first()).toBeVisible();
    await context.close();
    return;
  }
  await expect(own.getByTestId("plan-first-month")).toHaveText(`Este mes · ${label}${cop(amount)}`);
  await expect(own.getByText(`Total del mes desde ${nextMonth}`)).toBeVisible();
  await expect(own.getByTestId("plan-total")).toHaveText(cop(pkg.priceCop));
  await expectNoAxeViolations(own, "elegir-plan");
  await own.getByRole("button", { name: "Continuar" }).click();
  await expect(own).toHaveURL(/\/deportista$/);

  await own.goto("/deportista/plan");
  const thisMonth = own.getByRole("region", { name: "Plan de este mes" });
  await expect(thisMonth).toContainText(label);
  await expect(thisMonth).toContainText(cop(amount));
  await expectNoAxeViolations(own, "mi-plan");
  await own.goto(`/deportista/pagos/${bogotaMonth().slice(0, 7)}`);
  await expect(own.getByText(`${label} · ${dueLabel()}`)).toBeVisible();
  await expect(own.getByText("Pendiente", { exact: true })).toBeVisible();
  await expect(own.getByText("Vencido")).toHaveCount(0);

  // The admin adjusts it.
  const payment = await client.from("payments").select("id").eq("athlete_id", athlete.id).single();
  if (payment.error) throw new Error(`payments: ${payment.error.message}`);
  await page.goto(`/admin/pagos/${payment.data.id}`);
  await expect(page.getByRole("region", { name: "Datos del pago" })).toContainText(label);
  await page.getByRole("button", { name: "Ajustar cobro" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Ajustar cobro del primer mes" });
  await dialog.getByLabel(/Valor en COP/).fill("1000");
  await dialog.getByRole("button", { name: "Guardar ajuste" }).click();
  await expect(dialog.getByLabel(/Motivo/)).toHaveAccessibleDescription("Escribe el motivo.");
  await expectNoAxeViolations(page, "ajustar");
  await dialog.getByLabel(/Motivo/).fill("Festivo");
  await dialog.getByRole("button", { name: "Guardar ajuste" }).click();
  await expect(page.getByText("Cobro ajustado")).toBeVisible();
  await expect(page.getByText(/^Ajustado de .* por \$1\.000\. Motivo: Festivo$/)).toBeVisible();
  await expectNoAxeViolations(page, "ajustado");

  await own.reload();
  await expect(own.getByText(cop(1000))).toBeVisible();
  await context.close();
});

test("she pays the month she joined when she first logs in a later month", async ({ page }) => {
  const client = serviceClient();
  const athlete = await createAthleteWithoutPlan(client, { username: `e2efirstlate${runSuffix()}`, level: LEVEL });
  accounts.push(athlete);
  // In the group since the last day of the previous month: one class.
  const joinMonth = bogotaMonth(-1);
  const [year, month] = bogotaMonth().split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
  const joined = await client
    .from("athlete_group_memberships")
    .insert({ athlete_id: athlete.id, group_id: group.id, from_date: lastDay });
  if (joined.error) throw new Error(`athlete_group_memberships: ${joined.error.message}`);
  const amount = Math.round(pkg.priceCop / pkg.classesPerMonth);
  const label = `1 clase de ${spanishMonth(joinMonth)}`;

  await login(page, athlete);
  await expect(page).toHaveURL(/\/bienvenida\/plan$/);
  await page.getByText(pkg.name, { exact: true }).click();
  await expect(page.getByTestId("plan-first-month")).toHaveText(`Mes de ingreso · ${label}${cop(amount)}`);
  await expectNoAxeViolations(page, "elegir-plan-mes-anterior");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/deportista$/);

  await page.goto(`/deportista/pagos/${joinMonth.slice(0, 7)}`);
  await expect(page.getByText(`${label} · ${dueLabel()}`)).toBeVisible();
  await expect(page.getByText("Vencido")).toHaveCount(0);
});

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { enrollAthlete } from "./support/athletes";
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
import { createCharge, rejectPayment, removeReceipts, submitReceiptAs } from "./support/payments";
import {
  type TestPackage,
  bogotaMonth,
  cop,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  setPlan,
  spanishMonth,
} from "./support/plans";

/*
 * "Inicio" of the three roles with data, against a LOCAL Supabase (skipped when the local
 * env is not set, see support/local-supabase.ts), with axe (WCAG 2.2 AA) at the mobile and
 * desktop sizes of the artboards. Its empty states are in auth.spec.ts. Set
 * E2E_SCREENSHOT_DIR to save the implementation screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const SIZES = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<"admin" | "coach" | "sofia" | "mateo", TestAccount>;
let pkg: TestPackage;
let training: TestClass;
/** Surname of the athletes of this worker: with two workers there is a Mateo in each. */
let surname: string;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  surname = `Inicio${suffix}`;
  accounts = {
    admin: await createAccount(client, { username: `e2ehomeadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2ehomecoach${suffix}`, role: "coach" }),
    sofia: await createAthleteWithoutPlan(client, { username: `e2ehomesofia${suffix}`, level: 5 }),
    mateo: await createAccount(client, { username: `e2ehomemateo${suffix}`, role: "athlete" }),
  };
  await rename(client, accounts.coach, "Laura", "Pérez");
  await rename(client, accounts.sofia, "Sofía", surname);
  await rename(client, accounts.mateo, "Mateo", surname);
  await enrollAthlete(client, accounts.mateo.id, { modality: "recreational", level: null });

  pkg = await createPackage(client, { modality: "competitive", level: 5, priceCop: 200_000 });
  await setPlan(client, accounts.sofia.id, { packageId: pkg.id, personalizedQty: 0, effectiveMonth: bogotaMonth() });
  training = await createClassToday(client, {
    name: `Inicio ${suffix}`,
    coach: accounts.coach,
    athletes: [accounts.sofia],
    startsAt: "05:00",
    endsAt: "23:59",
  });
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().eq("coach_id", accounts.coach.id);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await removeReceipts(client, [accounts.sofia.id]);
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

/** axe at every size, without content cut on the sides. */
async function expectGoodAtEverySize(page: Page, name: string) {
  for (const size of SIZES) {
    await page.setViewportSize(size);
    // Next.js streams the <title> in, also after router.refresh(): wait for it.
    await expect(page).toHaveTitle(/\S/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/latinpro-home-impl-${name}-${size.width}.png`, fullPage: true });
  }
}

test("the athlete sees her next class, her payment and the classes of her plan", async ({ page }) => {
  const client = serviceClient();
  const month = spanishMonth(bogotaMonth());
  const paymentId = await createCharge(client, accounts.sofia.id, bogotaMonth());
  await login(page, accounts.sofia, /\/deportista$/);
  const main = page.getByRole("main");

  await expect(main.getByText("Hola, Sofía")).toBeVisible();
  await expect(main.getByText("Gimnasia artística · Nivel 5", { exact: true })).toBeVisible();
  await expect(main.getByRole("region", { name: "Próxima clase" })).toContainText(`Hoy · 05:00${training.name}`);
  const card = main.getByRole("link", { name: new RegExp(`Pago de ${month}`) });
  await expect(card).toContainText(cop(200_000));
  await expect(main.getByRole("region", { name: `Plan de ${month}` })).toContainText(
    `0 de ${pkg.classesPerMonth} clases tomadas este mes`,
  );
  await expect(main.getByRole("link", { name: "Subir comprobante" })).toBeVisible();
  await expectGoodAtEverySize(page, "deportista");

  await submitReceiptAs(accounts.sofia, paymentId, "REF-HOME-1");
  await page.reload();
  await expect(card).toContainText("Por confirmar");
  await expect(card).toContainText("Tu comprobante está en revisión.");
  await expect(main.getByRole("link", { name: /^Subir/ })).toHaveCount(0);

  await rejectPayment(accounts.admin, paymentId, "Ilegible: no se ve el monto");
  await page.reload();
  await expect(card).toContainText("Rechazado");
  await expect(card).toContainText("Motivo: Ilegible: no se ve el monto");
  await expectGoodAtEverySize(page, "deportista-rechazado");
  await main.getByRole("link", { name: "Subir de nuevo" }).click();
  await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${bogotaMonth().slice(0, 7)}/comprobante$`));
});

test("the coach goes from her class of today to its attendance, and the admin sees it", async ({ page, browser }) => {
  await login(page, accounts.coach, /\/entrenador$/);
  const main = page.getByRole("main");
  await expect(main.getByText("Hola, Laura")).toBeVisible();
  const row = main.getByRole("link", { name: new RegExp(training.name) });
  await expect(row).toContainText("1 deportista");
  await expect(row).toContainText("Pendiente");
  await expectGoodAtEverySize(page, "entrenador");

  await main.getByRole("link", { name: "Pasar asistencia" }).click();
  await expect(page).toHaveURL(new RegExp(`/entrenador/asistencia\\?clase=${training.key}$`));
  await page.getByRole("button", { name: "Marcar todas presentes" }).click();
  await page.getByRole("button", { name: "Guardar asistencia" }).click();
  await expect(page.getByText("Asistencia guardada")).toBeVisible();
  await page.goto("/entrenador");
  await expect(row).toContainText("Registrada");

  const admin = await browser.newPage({ extraHTTPHeaders: { "x-forwarded-for": randomIp() } });
  await login(admin, accounts.admin, /\/admin$/);
  await expect(admin.getByRole("main").getByRole("link", { name: /^Asistencia de hoy/ })).toContainText("%");
  await admin.close();
});

test("the admin sees who has no plan and opens the profile", async ({ page }) => {
  await login(page, accounts.admin, /\/admin$/);
  const main = page.getByRole("main");
  await expect(main.getByRole("list", { name: "Indicadores" }).getByRole("link")).toHaveCount(4);
  const alert = main.getByRole("group").filter({ hasText: /un plan\./ });
  await alert.getByText(/un plan\./).click();
  const mateo = alert.getByRole("link", { name: `Mateo ${surname}` });
  await expect(mateo).toBeVisible();
  await expect(alert.getByRole("link", { name: `Sofía ${surname}` })).toHaveCount(0);
  await expectGoodAtEverySize(page, "admin");

  await mateo.click();
  await expect(page).toHaveURL(new RegExp(`/admin/deportistas/${accounts.mateo.id}\\?tab=plan$`));
});

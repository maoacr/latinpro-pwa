import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { watchAlerts } from "./support/alerts";
import {
  type TestAccount,
  cleanup,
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
  chargeOf,
  cop,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  paymentDueEndDay,
  personalizedPriceCop,
  selectionsOf,
  setPlan,
  spanishMonth,
} from "./support/plans";

/*
 * Athlete plan selection and "Mi plan" (S2; ADR-0013, ADR-0036, ADR-0037 L57/L58)
 * against a LOCAL Supabase. Skipped when the local env is not set (see
 * e2e/support/local-supabase.ts). Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const PLAN_STEP = /\/bienvenida\/plan$/;
const HOME = /\/deportista$/;
const LEVEL = 5;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const accounts: TestAccount[] = [];
const packages: TestPackage[] = [];
let mine: TestPackage;
let other: TestPackage;
let recreational: TestPackage;

test.beforeAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  mine = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 180000 });
  other = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 240000 });
  recreational = await createPackage(client, { modality: "recreational", level: null, priceCop: 150000 });
  packages.push(mine, other, recreational);
});

test.afterAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  if (accounts.length) await cleanup(client, accounts);
  await deletePackages(client, packages);
});

async function athlete(prefix: string) {
  const account = await createAthleteWithoutPlan(serviceClient(), { username: `${prefix}${runSuffix()}`, level: LEVEL });
  accounts.push(account);
  return account;
}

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
  if (dir) await page.screenshot({ path: `${dir}/latinpro-plan-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

const radio = (page: Page, pkg: TestPackage) => page.getByRole("radio", { name: pkg.name, exact: true });

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("first login: plan step after the data, only her packages, month total, then home", async ({ page }) => {
      test.setTimeout(90_000);
      const client = serviceClient();
      const account = await athlete("e2eplanfirst");
      const alertsSeen = await watchAlerts(page);
      await login(page, account);
      await expect(page).toHaveURL(PLAN_STEP);

      // The private area stays closed until she chooses.
      await page.goto("/deportista");
      await expect(page).toHaveURL(PLAN_STEP);

      await expect(page.getByRole("heading", { level: 1, name: "Elige tu plan" })).toBeVisible();
      await expect(page.getByText("Puedes cambiarlo el mes siguiente desde Mi plan.")).toBeVisible();
      await expect(radio(page, mine)).toBeAttached();
      await expect(radio(page, mine)).toHaveAccessibleDescription(`${cop(180000)} por mes · Nivel ${LEVEL}`);
      await expect(radio(page, other)).toBeAttached();
      await expect(radio(page, recreational)).toHaveCount(0);
      await expect(page.getByText(/disciplina/i)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Atrás" })).toBeDisabled();
      await expect(page.getByTestId("plan-total")).toHaveText("$ — COP");
      await expectNoAxeViolations(page, `elegir-plan-${width}`);

      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page.getByRole("main").getByRole("alert")).toHaveText("Elige un paquete.");
      await expectNoAxeViolations(page, `elegir-plan-error-${width}`);

      await page.getByText(other.name, { exact: true }).click();
      await expect(radio(page, other)).toBeChecked();
      await expect(page.getByTestId("plan-total")).toHaveText(cop(240000));
      await page.getByRole("switch", { name: "Plan personalizado" }).click();
      await page.getByRole("button", { name: "Agregar una clase" }).click();
      await expect(page.getByTestId("plan-quantity")).toHaveText("2");
      const total = 240000 + (await personalizedPriceCop(client, 2));
      await expect(page.getByTestId("plan-total")).toHaveText(cop(total));
      await expectNoAxeViolations(page, `elegir-plan-personalizado-${width}`);

      const thisMonth = bogotaMonth();
      const appliesNow = bogotaDay() <= (await paymentDueEndDay(client));
      await page.getByRole("button", { name: "Continuar" }).click();
      await expect(page).toHaveURL(HOME);
      expect((await alertsSeen()).filter((text) => text.startsWith("No pudimos"))).toEqual([]);

      expect(await selectionsOf(client, account.id)).toEqual([
        { package_id: other.id, personalized_qty: 2, effective_month: appliesNow ? thisMonth : bogotaMonth(1) },
      ]);
      // First plan on days 1..payment_due_end_day: charged right away for this month.
      const charge = await chargeOf(client, account.id, thisMonth);
      if (appliesNow) {
        expect(charge).toEqual({ total_cop: total, package_id: other.id, personalized_qty: 2 });
      } else {
        expect(charge).toBeNull();
      }

      await page.goto("/bienvenida/plan");
      await expect(page).toHaveURL(HOME);
    });

    test("Mi plan: direct change from next month, then cancel the scheduled change", async ({ page }) => {
      test.setTimeout(90_000);
      const client = serviceClient();
      const account = await athlete("e2eplanmine");
      const thisMonth = bogotaMonth();
      const nextMonth = bogotaMonth(1);
      await setPlan(client, account.id, { packageId: mine.id, personalizedQty: 0, effectiveMonth: thisMonth });
      await login(page, account);
      await expect(page).toHaveURL(HOME);

      await page.goto("/deportista/plan");
      const main = page.getByRole("main");
      await expect(main.getByText("Tu paquete y tus clases de este mes.")).toBeVisible();
      await expect(main.getByText(mine.name, { exact: true })).toBeVisible();
      await expect(main.getByText(`Gimnasia artística · Nivel ${LEVEL}`)).toBeVisible();
      await expect(main.getByRole("region", { name: "Valor mensual" })).toContainText(cop(180000));
      await expect(main.getByText("Puedes cambiar tu plan. Se aplica el mes siguiente.")).toBeVisible();
      await expect(main.getByRole("button", { name: /Solicitar/ })).toHaveCount(0);
      await expectNoAxeViolations(page, `mi-plan-${width}`);

      await main.getByRole("button", { name: "Cambiar plan" }).click();
      await expect(main.getByRole("heading", { level: 2, name: "Elige tu plan" })).toBeVisible();
      await expect(radio(page, mine)).toBeChecked();
      await expect(radio(page, recreational)).toHaveCount(0);
      await expectNoAxeViolations(page, `mi-plan-cambiar-${width}`);
      await page.getByText(other.name, { exact: true }).click();
      await main.getByRole("button", { name: "Continuar" }).click();

      const scheduled = main.getByRole("region", { name: "Cambio programado" });
      await expect(scheduled).toBeVisible();
      await expect(scheduled).toContainText(`Aplica desde el 1 de ${spanishMonth(nextMonth)}`);
      await expect(scheduled).toContainText(`${other.name} · Nivel ${LEVEL} · ${cop(240000)}`);
      await expect(main.getByRole("region", { name: "Plan de este mes" })).toContainText(
        `${mine.name} · Nivel ${LEVEL}`,
      );
      await expect(main.getByRole("region", { name: "Plan de este mes" })).toContainText(cop(180000));
      expect(await selectionsOf(client, account.id)).toEqual([
        { package_id: mine.id, personalized_qty: 0, effective_month: thisMonth },
        { package_id: other.id, personalized_qty: 0, effective_month: nextMonth },
      ]);
      // A change never charges the current month.
      expect(await chargeOf(client, account.id, thisMonth)).toBeNull();
      await expectNoAxeViolations(page, `mi-plan-cambio-programado-${width}`);

      await scheduled.getByRole("button", { name: "Cancelar cambio" }).click();
      const confirm = main.getByRole("dialog", { name: "¿Cancelar el cambio de plan?" });
      await expect(confirm).toHaveAccessibleDescription(
        `Seguirás con ${mine.name.charAt(0).toLowerCase()}${mine.name.slice(1)} · Nivel ${LEVEL} en ${spanishMonth(nextMonth)}.`,
      );
      await expectNoAxeViolations(page, `mi-plan-cancelar-${width}`);
      await confirm.getByRole("button", { name: "Seguir con el cambio" }).click();
      await expect(confirm).toBeHidden();
      expect(await selectionsOf(client, account.id)).toHaveLength(2);

      await scheduled.getByRole("button", { name: "Cancelar cambio" }).click();
      await confirm.getByRole("button", { name: "Cancelar cambio" }).click();
      await expect(main.getByText("Tu paquete y tus clases de este mes.")).toBeVisible();
      await expect(scheduled).toHaveCount(0);
      expect(await selectionsOf(client, account.id)).toEqual([
        { package_id: mine.id, personalized_qty: 0, effective_month: thisMonth },
      ]);
    });
  });
}

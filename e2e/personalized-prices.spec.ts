import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { watchAlerts } from "./support/alerts";
import { expectAlignedFields } from "./support/form-layout";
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
  bogotaMonth,
  cop,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  setPlan,
} from "./support/plans";

/*
 * Price of a personalized class and its bundles (ADR-0009, ADR-0037, log L93) against a LOCAL
 * Supabase. Prices are of the whole academy and the other specs read them at the same time, so
 * this one only saves bundles of a quantity that nobody else chooses, and never the unit price.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LIST = "/admin/paquetes";
const LEVEL = 4;
/** A quantity for each test, so what one leaves chosen does not reach the next. */
const SIZES = { phone: 97, tablet: 96, desktop: 95, athlete: 94, notice: 93 } as const;
const bundleName = (size: number) => `${size} clases personalizadas`;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");
test.describe.configure({ mode: "serial" });

const accounts: TestAccount[] = [];
let pkg: TestPackage;
let unit = 0;

async function removeBundles() {
  const { error } = await serviceClient().from("personalized_tiers").delete().in("quantity", Object.values(SIZES));
  if (error) throw new Error(`personalized_tiers cleanup: ${error.message}`);
}

test.beforeAll(async () => {
  const client = serviceClient();
  await removeBundles();
  pkg = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 180000 });
  accounts.push(await createAccount(client, { username: `e2epriceadmin${runSuffix()}`, role: "admin" }));
  const { data, error } = await client.from("settings").select("value").eq("key", "personalized_unit_price_cop").single();
  if (error) throw new Error(`settings: ${error.message}`);
  unit = Number(data.value);
});

test.afterAll(async () => {
  if (skipReason) return;
  await cleanup(serviceClient(), accounts);
  await deletePackages(serviceClient(), [pkg]);
  await removeBundles();
});

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await fakePush(page, { permission: "denied" });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

const field = (page: Page, label: string) => page.locator("form:visible").getByLabel(label, { exact: true });
const row = (page: Page, size: number) => page.getByRole("listitem").filter({ hasText: bundleName(size) });

async function expectNoAxeViolations(page: Page) {
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

for (const [width, height, size] of [
  [390, 844, SIZES.phone],
  [834, 1112, SIZES.tablet],
  [1440, 900, SIZES.desktop],
] as const) {
  test(`the admin offers a bundle and takes it away at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const client = serviceClient();
    const alertsSeen = await watchAlerts(page);
    await login(page, accounts[0]);

    await page.goto(LIST);
    await expect(page.getByRole("heading", { name: "Clases personalizadas" })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByRole("link", { name: "Nuevo paquete de personalizadas" }).click();
    await field(page, "Cantidad de clases").fill(String(size));
    await field(page, "Precio en COP").fill(String(unit * size));
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(field(page, "Precio en COP")).toHaveAttribute("aria-invalid", "true");
    await expectAlignedFields(page);
    await expectNoAxeViolations(page);

    const price = unit * size - size * 1000;
    await field(page, "Precio en COP").fill(String(price));
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}$`));
    await expect(row(page, size)).toContainText(cop(price));
    expect((await alertsSeen()).filter((text) => text.startsWith("No pudimos"))).toEqual([]);

    // Somebody chose that quantity: she pays her classes one by one from the next charge on.
    const athlete = await createAthleteWithoutPlan(client, { username: `e2eprice${runSuffix()}`, level: LEVEL });
    accounts.push(athlete);
    await setPlan(client, athlete.id, { packageId: pkg.id, personalizedQty: size, effectiveMonth: bogotaMonth() });
    await page.getByRole("link", { name: `Editar ${bundleName(size)}` }).click();
    await expect(field(page, "Cantidad de clases")).toHaveValue(String(size));
    await field(page, "Activo").click();
    await page.getByRole("button", { name: "Guardar" }).click();
    const dialog = page.getByRole("alertdialog", { name: /^Cambia lo que paga/ });
    await expect(dialog).toContainText(bundleName(size));
    await expectNoAxeViolations(page);
    await dialog.getByRole("button", { name: "Guardar cambio" }).click();
    await expect(page).toHaveURL(new RegExp(`${LIST}$`));
    await expect(row(page, size)).toContainText("Inactivo");
  });
}

test("the form of the unit price opens with the price of today", async ({ page }) => {
  await login(page, accounts[0]);
  await page.goto(LIST);
  await page.getByRole("link", { name: "Editar Precio por clase" }).click();
  await expect(field(page, "Precio por clase en COP")).toHaveValue(String(unit));
  await expectAlignedFields(page);
  await expectNoAxeViolations(page);
  await field(page, "Precio por clase en COP").fill("0");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(field(page, "Precio por clase en COP")).toHaveAttribute("aria-invalid", "true");
});

test("an athlete sees the bundle with its saving and picks it", async ({ page }) => {
  test.setTimeout(90_000);
  const client = serviceClient();
  const size = SIZES.athlete;
  const price = unit * size - size * 1000;
  const { error } = await client.from("personalized_tiers").insert({ quantity: size, price_cop: price });
  if (error) throw new Error(`personalized_tiers: ${error.message}`);
  const athlete = await createAthleteWithoutPlan(client, { username: `e2epricepick${runSuffix()}`, level: LEVEL });
  accounts.push(athlete);

  await login(page, athlete);
  await expect(page).toHaveURL(/\/bienvenida\/plan$/);
  await page.getByText(pkg.name, { exact: true }).click();
  await page.getByRole("switch", { name: "Plan personalizado" }).click();
  await page.getByRole("button", { name: new RegExp(`^${bundleName(size)}`) }).click();
  await expect(page.getByTestId("plan-quantity")).toHaveText(String(size));
  await expect(page.getByTestId("plan-total")).toHaveText(cop(180000 + price));
  await expectNoAxeViolations(page);
});

test("an athlete reads that a new price changes what she pays, and opens her plan", async ({ page }) => {
  test.setTimeout(90_000);
  const client = serviceClient();
  const size = SIZES.notice;
  const price = unit * size - size * 1000;
  const athlete = await createAthleteWithoutPlan(client, { username: `e2epricenotice${runSuffix()}`, level: LEVEL });
  accounts.push(athlete);
  await setPlan(client, athlete.id, { packageId: pkg.id, personalizedQty: size, effectiveMonth: bogotaMonth() });
  const { error } = await client.from("personalized_tiers").insert({ quantity: size, price_cop: price });
  if (error) throw new Error(`personalized_tiers: ${error.message}`);

  await login(page, athlete);
  await page.goto("/deportista/notificaciones");
  const notice = page.getByRole("listitem").filter({ hasText: "Cambia el valor de tu plan" });
  await expect(notice).toContainText(`: ${cop(180000 + price)} al mes · Antes: ${cop(180000 + unit * size)}`);
  await expectNoAxeViolations(page);
  await notice.getByRole("link").click();
  await expect(page).toHaveURL(/\/deportista\/plan$/);
});

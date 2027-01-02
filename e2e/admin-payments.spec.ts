import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { createCharge, paymentOf, removeReceipts, submitReceiptAs } from "./support/payments";
import {
  type TestPackage,
  bogotaMonth,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  setPlan,
  spanishMonth,
} from "./support/plans";

/*
 * Admin "Pagos" (P4a / S4; ADR-0012, ADR-0037, docs L61) against a LOCAL Supabase:
 * inbox, receipt viewer, confirm, reject with a quick reason and manual payment.
 * Skipped when the local env is not set. Set E2E_SCREENSHOT_DIR to save screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LEVEL = 4;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const accounts: TestAccount[] = [];
let pkg: TestPackage;
let admin: TestAccount;

test.beforeAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  pkg = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 180000 });
  admin = await createAccount(client, { username: `paysadm${runSuffix()}`, role: "admin" });
  accounts.push(admin);
});

test.afterAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  await removeReceipts(
    client,
    accounts.map((account) => account.id),
  );
  if (accounts.length) await cleanup(client, accounts);
  await deletePackages(client, [pkg]);
});

/** An athlete with this month's charge; with a submitted receipt when `reference` is set. */
async function payment(prefix: string, reference: string | null) {
  const client = serviceClient();
  const account = await createAthleteWithoutPlan(client, { username: `${prefix}${runSuffix()}`, level: LEVEL });
  accounts.push(account);
  await setPlan(client, account.id, { packageId: pkg.id, personalizedQty: 0, effectiveMonth: bogotaMonth() });
  const paymentId = await createCharge(client, account.id, bogotaMonth());
  if (reference) await submitReceiptAs(account, paymentId, reference);
  return { account, paymentId };
}

async function loginAsAdmin(page: Page) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(admin.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(admin.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
}

async function expectNoAxeViolations(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-admin-pagos-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** In the list: the message of a new receipt opens the same screen (ADR-0039). */
const review = (page: Page, paymentId: string) =>
  page.locator(`a[href="/admin/pagos/${paymentId}"]:not([data-notice-message] a)`);

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("inbox lists the receipt to confirm; the viewer confirms it", async ({ page }) => {
      const client = serviceClient();
      const { paymentId } = await payment("payrev", "REF-ADMIN-1");
      const month = spanishMonth(bogotaMonth());
      await loginAsAdmin(page);

      await page.getByRole("link", { name: "Pagos", exact: true }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/admin\/pagos$/);
      await expect(page.getByRole("heading", { level: 1, name: "Pagos" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Por confirmar" })).toHaveAttribute("aria-current", "page");
      await expect(review(page, paymentId)).toBeVisible();
      await expect(page.getByRole("listitem").filter({ has: review(page, paymentId) })).toContainText(
        `Pago de ${month} · comprobante recibido`,
      );
      await expectNoAxeViolations(page, `bandeja-${width}`);

      await review(page, paymentId).click();
      await expect(page.getByRole("heading", { level: 1, name: "Revisar comprobante" })).toBeVisible();
      await expect(page.getByText(`Prueba Atleta · pago de ${month}`, { exact: true })).toBeVisible();
      await expect(page.getByText("REF-ADMIN-1")).toBeVisible();
      const receipt = await page.request.get(`/admin/pagos/${paymentId}/recibo`, { maxRedirects: 0 });
      expect(receipt.status()).toBe(302);
      await expectNoAxeViolations(page, `visor-${width}`);

      await page.getByRole("button", { name: "Confirmar pago" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText("La deportista verá el pago como Confirmado.");
      await expectNoAxeViolations(page, `confirmar-${width}`);
      await dialog.getByRole("button", { name: "Confirmar pago" }).click();
      await expect(page).toHaveURL(/\/admin\/pagos$/);
      await expect(page.getByText("Pago confirmado")).toBeVisible();
      expect(await paymentOf(client, paymentId)).toMatchObject({ status: "confirmed", manual: false });

      await page.getByRole("link", { name: "Confirmados" }).click();
      await expect(review(page, paymentId)).toBeVisible();
    });

    test("rejects with a quick reason and a mandatory written reason", async ({ page }) => {
      const client = serviceClient();
      const { paymentId } = await payment("payrej", "REF-ADMIN-2");
      await loginAsAdmin(page);
      await page.goto(`/admin/pagos/${paymentId}`);

      await page.getByRole("button", { name: "Rechazar" }).click();
      const dialog = page.getByRole("alertdialog");
      await dialog.getByRole("button", { name: "Rechazar pago" }).click();
      await expect(dialog.getByText("Escribe un motivo para rechazar el pago.")).toBeVisible();
      expect((await paymentOf(client, paymentId)).status).toBe("to_confirm");
      await expectNoAxeViolations(page, `rechazar-${width}`);

      await dialog.getByRole("radio", { name: "Ilegible" }).click();
      await dialog.getByLabel(/Motivo del rechazo/).fill("no se ve el monto");
      await dialog.getByRole("button", { name: "Rechazar pago" }).click();
      await expect(page).toHaveURL(/\/admin\/pagos$/);
      expect(await paymentOf(client, paymentId)).toMatchObject({
        status: "pending",
        rejection_reason: "Ilegible: no se ve el monto",
      });

      await page.getByRole("link", { name: "Rechazados" }).click();
      await expect(page.getByRole("listitem").filter({ has: review(page, paymentId) })).toContainText(
        "Motivo: Ilegible: no se ve el monto",
      );
    });

    test("registers a manual payment with the warning and a mandatory note", async ({ page }) => {
      const client = serviceClient();
      const { paymentId } = await payment("payman", null);
      await loginAsAdmin(page);
      await page.goto(`/admin/pagos/${paymentId}`);
      await expect(page.getByText("Sin comprobante")).toBeVisible();
      await expect(page.getByRole("button", { name: "Confirmar pago" })).toHaveCount(0);

      await page.getByRole("button", { name: "Registrar pago manual" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText(
        "Vas a confirmar este pago sin comprobante de la deportista. Quedará registrado quién lo confirmó y el motivo.",
      );
      await dialog.getByRole("button", { name: "Registrar pago manual" }).click();
      await expect(dialog.getByText("Escribe el motivo del pago manual.")).toBeVisible();
      expect((await paymentOf(client, paymentId)).status).toBe("pending");
      await expectNoAxeViolations(page, `manual-${width}`);

      await dialog.getByLabel(/Motivo del pago manual/).fill("Pagó en efectivo en la sede");
      await dialog.getByRole("button", { name: "Registrar pago manual" }).click();
      await expect(page).toHaveURL(/\/admin\/pagos$/);
      expect(await paymentOf(client, paymentId)).toMatchObject({
        status: "confirmed",
        manual: true,
        manual_note: "Pagó en efectivo en la sede",
      });
    });

    test("athlete profile Pagos tab registers the manual payment of the oldest open month", async ({ page }) => {
      const client = serviceClient();
      const { account, paymentId } = await payment("payficha", null);
      const month = spanishMonth(bogotaMonth());
      await loginAsAdmin(page);
      await page.goto(`/admin/deportistas/${account.id}`);
      await page.getByRole("navigation", { name: "Secciones del perfil" }).getByRole("link", { name: "Pagos" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/deportistas/${account.id}\\?tab=pagos$`));
      const list = page.getByRole("list", { name: "Pagos de la deportista" });
      await expect(list).toContainText(`Pago de ${month}`);
      await expect(list.locator(`a[href="/admin/pagos/${paymentId}"]`)).toBeVisible();
      await expectNoAxeViolations(page, `ficha-pagos-${width}`);

      await page.getByRole("button", { name: "Registrar pago manual" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toContainText(`Pago de ${month}`);
      await dialog.getByLabel(/Motivo del pago manual/).fill("Transferencia sin comprobante");
      await dialog.getByRole("button", { name: "Registrar pago manual" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/deportistas/${account.id}\\?tab=pagos$`));
      await expect(list).toContainText("Confirmado el");
      await expect(page.getByRole("button", { name: "Registrar pago manual" })).toHaveCount(0);
      expect(await paymentOf(client, paymentId)).toMatchObject({ status: "confirmed", manual: true });
    });

    test("a month with no payments shows the empty list", async ({ page }) => {
      await loginAsAdmin(page);
      await page.goto(`/admin/pagos?mes=${bogotaMonth(1).slice(0, 7)}`);
      await expect(page.getByRole("heading", { level: 2, name: "No hay pagos en esta lista" })).toBeVisible();
      await expectNoAxeViolations(page, `vacio-${width}`);
    });
  });
}

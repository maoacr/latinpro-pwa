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
import {
  createBrebKey,
  createCharge,
  deleteBrebKeys,
  giveExpiredReceipt,
  paymentOf,
  receiptObjects,
  rejectPayment,
  removeReceipts,
} from "./support/payments";
import {
  type TestPackage,
  bogotaDay,
  bogotaMonth,
  cop,
  createAthleteWithoutPlan,
  createPackage,
  deletePackages,
  paymentDueEndDay,
  setPlan,
  spanishMonth,
} from "./support/plans";

/*
 * Athlete "Pagos" (S3; ADR-0012, ADR-0014, ADR-0034, docs L60) against a LOCAL Supabase.
 * Skipped when the local env is not set (see e2e/support/local-supabase.ts). Set
 * E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const LEVEL = 4;
const MB = 1024 * 1024;
const WHATSAPP = "https://wa.me/573232940600";

// 1 × 1 PNG: compressed to WebP in the browser before the upload.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

const accounts: TestAccount[] = [];
const keys: string[] = [];
let pkg: TestPackage;
let admin: TestAccount;
let holderKey: string;
let holderName: string;

test.beforeAll(async () => {
  if (skipReason) return;
  const client = serviceClient();
  pkg = await createPackage(client, { modality: "competitive", level: LEVEL, priceCop: 180000 });
  admin = await createAccount(client, { username: `payadm${runSuffix()}`, role: "admin" });
  accounts.push(admin);
  holderKey = `@e2e${runSuffix()}`;
  holderName = `Titular E2E ${runSuffix()}`;
  keys.push(await createBrebKey(client, { label: "Secundaria E2E", key: holderKey, accountHolder: holderName }));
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
  await deleteBrebKeys(client, keys);
});

async function athlete(prefix: string, { charged }: { charged: boolean }) {
  const client = serviceClient();
  const account = await createAthleteWithoutPlan(client, { username: `${prefix}${runSuffix()}`, level: LEVEL });
  accounts.push(account);
  if (!charged) {
    // A plan from next month: past the plan step of the first login, with no charge yet.
    await setPlan(client, account.id, { packageId: pkg.id, personalizedQty: 0, effectiveMonth: bogotaMonth(1) });
    return { account, paymentId: null };
  }
  await setPlan(client, account.id, { packageId: pkg.id, personalizedQty: 0, effectiveMonth: bogotaMonth() });
  return { account, paymentId: await createCharge(client, account.id, bogotaMonth()) };
}

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/deportista$/);
}

async function expectNoAxeViolations(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-pagos-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Chooses the receipt once the form is hydrated (a file set before is not seen by React). */
async function chooseReceipt(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await expect(async () => {
    await page.getByLabel(/Toca para elegir la imagen o el PDF/).setInputFiles(file);
    await expect(page.getByText(file.name, { exact: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
}

const segment = () => bogotaMonth().slice(0, 7);

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test.describe(`at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    test("without charges: the Pagos item opens the empty state", async ({ page }) => {
      const { account } = await athlete("payempty", { charged: false });
      await login(page, account);
      await page.getByRole("link", { name: "Pagos" }).filter({ visible: true }).first().click();
      await expect(page).toHaveURL(/\/deportista\/pagos$/);
      await expect(page.getByRole("heading", { level: 1, name: "Pagos" })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Aún no tienes pagos" })).toBeVisible();
      await expect(page.getByText("Tu primer pago aparecerá aquí cuando lo generemos para tu plan.")).toBeVisible();
      await expectNoAxeViolations(page, `vacio-${width}`);
    });

    test("pays with Bre-B: keys, invalid files rejected, receipt sent with its details", async ({ page, context }) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const client = serviceClient();
      const { account, paymentId } = await athlete("paysend", { charged: true });
      const month = spanishMonth(bogotaMonth());
      const overdue = bogotaDay() > (await paymentDueEndDay(client));
      await login(page, account);

      await page.goto("/deportista/pagos");
      await expect(page.getByText("Estado de tus pagos mensuales.")).toBeVisible();
      const row = page.getByRole("link", { name: new RegExp(`Pago de ${month}`) });
      await expect(row).toContainText(cop(180000));
      await expect(row).toContainText(overdue ? "Vencido" : "Pendiente");
      await expectNoAxeViolations(page, `lista-${width}`);

      await page.getByRole("link", { name: "Pagar con Bre-B" }).click();
      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}/bre-b$`));
      await expect(page.getByRole("heading", { level: 1, name: "Pagar con Bre-B" })).toBeVisible();
      await expect(page.getByText(holderKey, { exact: true })).toBeVisible();
      await expect(page.getByText(holderName, { exact: true })).toBeVisible();
      await expect(page.getByText(`Vence el ${await paymentDueEndDay(client)} de ${month}`)).toBeVisible();
      const copies = page.getByRole("button", { name: "Copiar llave Bre-B" });
      expect(await copies.count()).toBeGreaterThanOrEqual(2);
      // The copy button of this run's key (other workers add their own keys).
      await page
        .getByText(holderKey, { exact: true })
        .locator("xpath=../..")
        .getByRole("button", { name: "Copiar llave Bre-B" })
        .click();
      await expect(page.getByText("Llave copiada")).toBeVisible();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(holderKey);
      await expectNoAxeViolations(page, `bre-b-${width}`);

      // No receipt yet, or a month that is not hers: the receipt route answers 404.
      for (const month of [segment(), "1999-01", "historial"]) {
        const missing = await page.request.get(`/deportista/pagos/${month}/recibo`, { maxRedirects: 0 });
        expect(missing.status()).toBe(404);
      }

      await page.getByRole("link", { name: "Subir comprobante" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Subir comprobante" })).toBeVisible();
      await expect(page.getByLabel(/Monto a pagar/)).toHaveValue(cop(180000));
      const input = page.getByLabel(/Toca para elegir la imagen o el PDF/);

      await input.setInputFiles({ name: "foto.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
      await expect(page.getByText("El comprobante debe ser una imagen JPG o PNG, o un PDF.")).toBeVisible();
      await input.setInputFiles({ name: "grande.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * MB + 1) });
      await expect(page.getByText("El archivo pesa 5,0 MB; el máximo es 5,0 MB.")).toBeVisible();
      await page.getByRole("button", { name: "Enviar comprobante" }).click();
      expect(await paymentOf(client, paymentId as string)).toMatchObject({ status: "pending", receipt_path: null });
      expect(await receiptObjects(client, account.id)).toEqual([]);
      await expectNoAxeViolations(page, `subir-error-${width}`);

      await chooseReceipt(page, { name: "comprobante.pdf", mimeType: "application/pdf", buffer: PDF });
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
      await page.getByLabel(/Fecha del pago/).fill(today);
      await page.getByLabel(/Referencia de la transferencia/).fill("  REF-E2E  ");
      await page.getByRole("button", { name: "Enviar comprobante" }).click();

      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}$`));
      await expect(page.getByRole("heading", { level: 1, name: `Pago de ${month}` })).toBeVisible();
      await expect(page.getByRole("region", { name: "Resumen del pago" })).toContainText("Por confirmar");
      await expect(page.getByText("Comprobante enviado").first()).toBeVisible();
      await expect(page.getByText("La academia revisará tu pago")).toBeVisible();
      expect(await paymentOf(client, paymentId as string)).toMatchObject({
        status: "to_confirm",
        receipt_mime_type: "application/pdf",
        paid_on: today,
        transfer_reference: "REF-E2E",
      });
      expect(await receiptObjects(client, account.id)).toHaveLength(1);
      // The receipt link signs a fresh URL when opened (no expired token).
      const receipt = await page.request.get(`/deportista/pagos/${segment()}/recibo`, { maxRedirects: 0 });
      expect(receipt.status()).toBe(302);
      expect(receipt.headers().location).toContain("/storage/v1/object/sign/receipts/");
      await expectNoAxeViolations(page, `detalle-${width}`);

      await page.goto(`/deportista/pagos/${segment()}/comprobante`);
      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}$`));
    });

    test("rejected: reason, new receipt compressed to WebP, contact and history", async ({ page }) => {
      const client = serviceClient();
      const { account, paymentId } = await athlete("payrej", { charged: true });
      const month = spanishMonth(bogotaMonth());
      await login(page, account);

      await page.goto(`/deportista/pagos/${segment()}/comprobante`);
      await chooseReceipt(page, { name: "c.pdf", mimeType: "application/pdf", buffer: PDF });
      await page.getByRole("button", { name: "Enviar comprobante" }).click();
      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}$`));
      const reason = "el comprobante no muestra la referencia de la transferencia.";
      await rejectPayment(admin, paymentId as string, reason);

      await page.goto(`/deportista/pagos/${segment()}`);
      await expect(page.getByText("Revisa por qué se rechazó y vuelve a enviarlo.")).toBeVisible();
      await expect(page.getByText(`Motivo: ${reason}`)).toBeVisible();
      await expect(page.getByRole("link", { name: "Contactar a la academia" })).toHaveAttribute("href", WHATSAPP);
      await expectNoAxeViolations(page, `rechazado-${width}`);

      await page.goto("/deportista/pagos/historial");
      await expect(page.getByRole("heading", { level: 1, name: "Historial" })).toBeVisible();
      await page.getByRole("button", { name: "Rechazados" }).click();
      const history = page.getByRole("list", { name: "Historial de pagos" });
      const title = month.charAt(0).toUpperCase() + month.slice(1);
      await expect(history).toContainText(title);
      await expect(history).toContainText("Rechazado el");
      await page.getByRole("button", { name: "Confirmados" }).click();
      await expect(page.getByText("Aún no tienes pagos en esta lista.")).toBeVisible();
      await expectNoAxeViolations(page, `historial-${width}`);

      await page.goto(`/deportista/pagos/${segment()}`);
      await page.getByRole("link", { name: "Subir un nuevo comprobante" }).click();
      await chooseReceipt(page, { name: "foto.png", mimeType: "image/png", buffer: PNG });
      await page.getByRole("button", { name: "Enviar comprobante" }).click();
      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}$`));
      const stored = await paymentOf(client, paymentId as string);
      expect(stored).toMatchObject({ status: "to_confirm", rejection_reason: null, paid_on: null, transfer_reference: null });
      expect(["image/webp", "image/jpeg"]).toContain(stored.receipt_mime_type);
      await expect(page.getByRole("img", { name: "Comprobante enviado" })).toBeVisible();
    });

    test("a submission the server refuses removes its uploaded file", async ({ page, context }) => {
      const client = serviceClient();
      const { account, paymentId } = await athlete("payorphan", { charged: true });
      await login(page, account);
      const stale = await context.newPage();
      await stale.goto(`/deportista/pagos/${segment()}/comprobante`);
      await chooseReceipt(stale, { name: "tarde.pdf", mimeType: "application/pdf", buffer: PDF });

      await page.goto(`/deportista/pagos/${segment()}/comprobante`);
      await chooseReceipt(page, { name: "primero.pdf", mimeType: "application/pdf", buffer: PDF });
      await page.getByRole("button", { name: "Enviar comprobante" }).click();
      await expect(page).toHaveURL(new RegExp(`/deportista/pagos/${segment()}$`));
      const stored = await paymentOf(client, paymentId as string);

      // The payment is no longer pending: the second submission is refused and its file removed.
      await stale.getByRole("button", { name: "Enviar comprobante" }).click();
      await expect(stale.getByText("El comprobante no es válido. Revisa el archivo y la fecha.")).toBeVisible();
      expect(await paymentOf(client, paymentId as string)).toEqual(stored);
      expect(await receiptObjects(client, account.id)).toEqual([(stored.receipt_path as string).split("/")[1]]);
    });

    test("an expired receipt is deleted once, and the payment stays for her and for the admin", async ({ page, browser }) => {
      const secret = process.env.CRON_SECRET;
      test.skip(!secret, "the scheduled jobs need CRON_SECRET");
      const client = serviceClient();
      const { account, paymentId } = await athlete("payexpired", { charged: true });
      await giveExpiredReceipt(client, account.id, paymentId as string);
      await login(page, account);
      const receipt = `/deportista/pagos/${segment()}/recibo`;
      expect((await page.request.get(receipt, { maxRedirects: 0 })).status()).toBe(302);

      const clean = (authorization: string) => page.request.post("/api/pagos/limpieza", { headers: { authorization } });
      expect((await clean("Bearer no")).status()).toBe(401);
      expect(await receiptObjects(client, account.id)).toHaveLength(1);
      for (let run = 0; run < 2; run++) expect((await clean(`Bearer ${secret}`)).status()).toBe(200);
      expect(await receiptObjects(client, account.id)).toEqual([]);
      const events = await client.from("payment_events").select("action").eq("payment_id", paymentId).eq("action", "receipt_deleted");
      expect(events.data).toHaveLength(1);
      expect(await paymentOf(client, paymentId as string)).toMatchObject({ status: "confirmed" });

      await page.goto(`/deportista/pagos/${segment()}`);
      await expect(page.getByText("Comprobante eliminado por antigüedad")).toBeVisible();
      await expect(page.getByText("El pago sigue registrado.")).toBeVisible();
      await expect(page.getByText("Confirmado").first()).toBeVisible();
      expect((await page.request.get(receipt, { maxRedirects: 0 })).status()).toBe(404);
      await expectNoAxeViolations(page, `comprobante-eliminado-${width}`);

      const context = await browser.newContext({ viewport: { width, height } });
      try {
        const office = await context.newPage();
        await office.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
        await office.goto("/login");
        await office.getByLabel("Usuario", { exact: true }).fill(admin.username);
        await office.getByLabel("Contraseña", { exact: true }).fill(admin.password);
        await office.getByRole("button", { name: "Ingresar" }).click();
        await expect(office).toHaveURL(/\/admin$/);
        await office.goto(`/admin/pagos/${paymentId}`);
        await expect(office.getByText("Comprobante eliminado por antigüedad")).toBeVisible();
        await expectNoAxeViolations(office, `admin-comprobante-eliminado-${width}`);
      } finally {
        await context.close();
      }
    });
  });
}

import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { DOCUMENT_MESSAGES } from "../src/lib/documents/document";

import { createClassToday, rename } from "./support/attendance";
import {
  documentFiles,
  removeDocuments,
  removeRequests,
  scannedPdf,
  seedDocument,
  seedRequest,
  storedDocuments,
} from "./support/documents";
import {
  type TestAccount,
  cleanup,
  createAccount,
  localSupabaseSkipReason,
  randomIp,
  runSuffix,
  serviceClient,
} from "./support/local-supabase";
import { PHOTO_FILE } from "./support/photos";

/*
 * Requested documents (ADR-0033, ADR-0014) against a LOCAL Supabase: the admin says what the
 * athletes and the coaches must deliver, each one uploads, replaces and deletes hers, the admin
 * does it for anybody, a coach only reads the ones of her own athletes besides her own, and
 * retiring an athlete deletes them. Who can read each row and file, and that there is never more
 * than one file per document, is covered by supabase/tests/32_requested_documents.sql. "Eliminar
 * todos los documentos" of the academy is only opened here: confirming it would delete the ones of
 * the specs that run at the same time. For the same reason nothing here counts how many documents
 * are pending. Set E2E_SCREENSHOT_DIR to save the screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

type Person = "admin" | "coach" | "other" | "mate" | "phone" | "desktop" | "sofia" | "luna" | "retire";
let accounts: Record<Person, TestAccount>;
let scan: Buffer;
/** What the academy asks, with names of this run. */
let medical: { id: string; name: string };
let image: { id: string; name: string };
let resume: { id: string; name: string };
const created: string[] = [];

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  const account = (person: Person, role: TestAccount["role"]) =>
    createAccount(client, { username: `e2edoc${person}${suffix}`, role });
  accounts = {
    admin: await account("admin", "admin"),
    coach: await account("coach", "coach"),
    other: await account("other", "coach"),
    mate: await account("mate", "coach"),
    phone: await account("phone", "athlete"),
    desktop: await account("desktop", "athlete"),
    sofia: await account("sofia", "athlete"),
    luna: await account("luna", "athlete"),
    retire: await account("retire", "athlete"),
  };
  await rename(client, accounts.sofia, "Sofía", `Documentos${suffix}`);
  const hours = { startsAt: "06:00", endsAt: "07:00" };
  await createClassToday(client, { name: `Mías ${suffix}`, coach: accounts.coach, athletes: [accounts.sofia], ...hours });
  await createClassToday(client, { name: `Otras ${suffix}`, coach: accounts.other, athletes: [accounts.luna], ...hours });
  const ask = async (audience: "athlete" | "coach", label: string) => {
    const name = `${label} ${suffix}`;
    created.push(name);
    return { id: await seedRequest(client, audience, name), name };
  };
  medical = await ask("athlete", "Certificado médico");
  image = await ask("athlete", "Autorización de imagen");
  resume = await ask("coach", "Hoja de vida");
  scan = await scannedPdf();
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().in("coach_id", [accounts.coach.id, accounts.other.id]);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await removeDocuments(client, Object.values(accounts).map(({ id }) => id));
  await removeRequests(client, created);
  await cleanup(client, Object.values(accounts));
});

const HOME = { admin: "/admin", coach: "/entrenador", athlete: "/deportista" } as const;

async function login(page: Page, account: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(account.username);
  await page.getByLabel("Contraseña", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(new RegExp(`${HOME[account.role]}$`));
}

async function check(page: Page, shot: string) {
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-documentos-impl-${shot}.png`, fullPage: true });
  // Next.js streams the <title> in, also after router.refresh(): wait for it.
  await expect(page).toHaveTitle(/\S/);
  expect((await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations).toEqual([]);
}

/** Names carry the run in them, so they are never a pattern. */
const list = (page: Page) => page.getByRole("region", { name: "Documentos", exact: true });
const row = (page: Page, { name }: { name: string }) => list(page).getByRole("listitem").filter({ hasText: name });

/** Chooses the file once the form is hydrated (a file set before is not seen by React). */
async function choose(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await expect(async () => {
    await page.locator("form:visible").getByLabel(/Elige un PDF o una foto/).setInputFiles(file);
    await expect(page.getByText(file.name, { exact: true }).filter({ visible: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
}

async function upload(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await choose(page, file);
  await page.getByRole("button", { name: "Subir documento" }).click();
}

const pdf = (name = "escaneo_certificado.pdf") => ({ name, mimeType: "application/pdf", buffer: scan });
const DEVICES = [
  ["phone", { width: 390, height: 844 }],
  ["desktop", { width: 1440, height: 900 }],
] as const;

for (const [device, viewport] of DEVICES) {
  test(`${device}: she delivers, replaces and deletes what the academy asks`, async ({ page }) => {
    const client = serviceClient();
    const her = accounts[device];
    await page.setViewportSize(viewport);
    await login(page, her);
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("link", { name: "Mis documentos" }).click();
    await expect(page).toHaveURL(/\/deportista\/documentos$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mis documentos" })).toBeVisible();
    await expect(row(page, medical)).toContainText("Pendiente");
    await expect(row(page, image)).toContainText("Pendiente");
    // What is asked to the coaches is not hers.
    await expect(row(page, resume)).toHaveCount(0);
    await check(page, `pendientes-${device}`);

    await page.getByRole("link", { name: `Subir ${medical.name}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Subir documento" })).toBeVisible();
    await expect(page.getByRole("form", { name: medical.name })).toBeVisible();
    await expect(page.locator("form:visible").getByRole("textbox")).toHaveCount(0);
    await page.getByRole("button", { name: "Subir documento" }).click();
    await expect(page.getByText(DOCUMENT_MESSAGES.fileRequired)).toBeVisible();
    await check(page, `subir-error-${device}`);
    await choose(page, pdf());
    await check(page, `subir-${device}`);
    await page.getByRole("button", { name: "Subir documento" }).click();
    await expect(page.getByText("Documento subido")).toBeVisible();
    await expect(page).toHaveURL(/\/deportista\/documentos$/);
    await expect(row(page, medical)).toContainText("Entregado");
    await expect(row(page, image)).toContainText("Pendiente");
    const [first] = await documentFiles(client, her.id);
    // Lighter than what she sent, and nothing left in the inbox.
    expect(first.size).toBeLessThan(scan.length / 2);
    expect(await documentFiles(client, her.id, "document-inbox")).toEqual([]);
    const [stored] = await storedDocuments(client, her.id);
    const opened = await page.request.get(`/api/documentos/${stored.id}`);
    expect(opened.status()).toBe(200);
    expect((await opened.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await check(page, `lista-${device}`);

    // Another file for the same document asks first and takes the place of the previous one.
    await page.getByRole("link", { name: `Reemplazar ${medical.name}` }).click();
    await upload(page, PHOTO_FILE);
    const dialog = page.getByRole("alertdialog", { name: "¿Reemplazar documento?" });
    await expect(dialog).toContainText(medical.name);
    expect(await documentFiles(client, her.id)).toEqual([first]);
    await check(page, `reemplazar-${device}`);
    await dialog.getByRole("button", { name: "Reemplazar documento" }).click();
    await expect(page.getByText("Documento reemplazado")).toBeVisible();
    await expect(row(page, medical)).toContainText("Foto");
    expect(await storedDocuments(client, her.id)).toEqual([stored]);
    const [second, ...rest] = await documentFiles(client, her.id);
    expect(rest).toEqual([]);
    expect(second.path).not.toBe(first.path);

    await page.getByRole("button", { name: `Eliminar ${medical.name}` }).click();
    await page
      .getByRole("alertdialog", { name: "¿Eliminar documento?" })
      .getByRole("button", { name: "Eliminar documento" })
      .click();
    await expect(row(page, medical)).toContainText("Pendiente");
    await expect(list(page)).toBeFocused();
    expect(await documentFiles(client, her.id)).toEqual([]);
  });

  test(`${device}: the admin says what each one must deliver`, async ({ page }) => {
    const client = serviceClient();
    const name = `Carnet de la EPS ${device} ${runSuffix()}`;
    created.push(name);
    await page.setViewportSize(viewport);
    await login(page, accounts.admin);
    await page.goto("/admin/documentos");
    const asked = page.getByRole("region", { name: "Documentos solicitados" });
    const item = asked.getByRole("listitem").filter({ hasText: name });
    const add = page.getByRole("form", { name: "Agregar documento" });
    // Typed again until the form is hydrated and keeps it.
    await expect(async () => {
      await add.getByLabel("Nombre del documento").fill(name);
      await add.getByRole("button", { name: "Agregar" }).click();
      await expect(item).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(item).toContainText("Entregado por 0 de");

    // Never twice, however it is written.
    await add.getByLabel("Nombre del documento").fill(name.toUpperCase());
    await add.getByRole("button", { name: "Agregar" }).click();
    await expect(add.getByText("Ya está en la lista.")).toBeVisible();
    await check(page, `admin-lista-${device}`);

    // A file already delivered stays when it is no longer asked.
    const { data } = await client.from("requested_documents").select("id").eq("name", name).single();
    await seedDocument(client, accounts.luna.id, data!.id, accounts.luna.id);
    await page.reload();
    await expect(item).toContainText("Entregado por 1 de");
    await item.getByRole("button", { name: `Dejar de pedir ${name}` }).click();
    const dialog = page.getByRole("alertdialog", { name: `¿Dejar de pedir «${name}»?` });
    await expect(dialog).toContainText("El archivo ya entregado se conserva.");
    await check(page, `admin-dejar-${device}`);
    await dialog.getByRole("button", { name: "Dejar de pedir" }).click();
    await expect(item).toContainText("Ya no se pide");
    await page.goto(`/admin/deportistas/${accounts.luna.id}?tab=documentos`);
    await expect(row(page, { name })).toContainText("Ya no se pide");
    await expect(row(page, { name }).getByRole("link", { name: `Ver ${name}` })).toBeVisible();
    await expect(row(page, { name }).getByRole("link", { name: /^Reemplazar/ })).toHaveCount(0);

    // The coaches have a list of their own.
    await page.goto("/admin/documentos?de=entrenadores");
    await expect(asked.getByRole("listitem").filter({ hasText: resume.name })).toBeVisible();
    await expect(item).toHaveCount(0);
    await check(page, `admin-entrenadores-${device}`);
  });

  test(`${device}: the admin finds, uploads and deletes the ones of an athlete`, async ({ page }) => {
    const client = serviceClient();
    const { admin, sofia } = accounts;
    await removeDocuments(client, [sofia.id]);
    await client.from("documents").delete().eq("owner_id", sofia.id);
    await seedDocument(client, sofia.id, image.id, sofia.id);
    await page.setViewportSize(viewport);
    await login(page, admin);
    await page.goto("/admin/documentos");
    const search = page.getByRole("searchbox", { name: "Buscar por deportista o documento" });
    await search.fill("autorizacion sofia");
    await search.press("Enter");
    await expect(page).toHaveURL(/q=autorizacion/);
    const files = page.getByRole("region", { name: "Archivos entregados" });
    await expect(files.getByRole("listitem").filter({ hasText: image.name })).toBeVisible();
    await check(page, `admin-${device}`);
    await page.getByRole("button", { name: "Eliminar todos los documentos" }).click();
    const all = page.getByRole("alertdialog", { name: "¿Eliminar todos los documentos?" });
    await expect(all.getByRole("button", { name: "Eliminar todos los documentos" })).toBeDisabled();
    await check(page, `admin-eliminar-${device}`);
    await all.getByRole("button", { name: "Cancelar" }).click();

    await page.goto(`/admin/deportistas/${sofia.id}?tab=documentos`);
    await page.getByRole("link", { name: `Subir ${medical.name}` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/deportistas/${sofia.id}/documentos/subir/${medical.id}$`));
    await upload(page, pdf());
    await expect(page.getByText("Documento subido")).toBeVisible();
    await expect(row(page, medical)).toContainText("Subido por la academia");
    await check(page, `ficha-${device}`);

    await page.getByRole("button", { name: "Eliminar todos", exact: true }).click();
    const hers = page.getByRole("alertdialog", { name: "¿Eliminar todos los documentos?" });
    await expect(hers).toContainText("Se eliminarán 2 documentos de esta deportista.");
    await hers.getByLabel("Escribe ELIMINAR para confirmar").fill("ELIMINAR");
    await hers.getByRole("button", { name: "Eliminar todos" }).click();
    await expect(row(page, medical)).toContainText("Pendiente");
    expect(await documentFiles(client, sofia.id)).toEqual([]);
  });

  test(`${device}: a coach delivers hers, and only she and the admin see it`, async ({ page }) => {
    const client = serviceClient();
    const { admin, mate, coach } = accounts;
    await removeDocuments(client, [mate.id]);
    await client.from("documents").delete().eq("owner_id", mate.id);
    await page.setViewportSize(viewport);
    await login(page, mate);
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    await page.getByRole("link", { name: "Mis documentos" }).click();
    await expect(page).toHaveURL(/\/entrenador\/documentos$/);
    await expect(row(page, resume)).toContainText("Pendiente");
    await expect(row(page, medical)).toHaveCount(0);
    await page.getByRole("link", { name: `Subir ${resume.name}` }).click();
    await upload(page, pdf("hoja_de_vida.pdf"));
    await expect(page.getByText("Documento subido")).toBeVisible();
    await expect(row(page, resume)).toContainText("Entregado");
    await check(page, `entrenador-propios-${device}`);
    const [stored] = await storedDocuments(client, mate.id);
    expect((await page.request.get(`/api/documentos/${stored.id}`)).status()).toBe(200);

    for (const [who, status] of [[coach, 404], [accounts.sofia, 404], [admin, 200]] as const) {
      await page.context().clearCookies();
      await login(page, who);
      expect((await page.request.get(`/api/documentos/${stored.id}`)).status()).toBe(status);
    }
    await page.goto(`/admin/entrenadores/${mate.id}`);
    await expect(row(page, resume)).toContainText("Entregado");
    await check(page, `ficha-entrenador-${device}`);
  });
}

test("the coach reads the ones of her athletes, and nobody else's", async ({ page }) => {
  const client = serviceClient();
  const { coach, sofia, luna, retire } = accounts;
  for (const { id } of [sofia, luna]) await client.from("documents").delete().eq("owner_id", id);
  await seedDocument(client, sofia.id, medical.id, sofia.id);
  await seedDocument(client, luna.id, medical.id, luna.id);
  await login(page, coach);
  await page.goto(`/entrenador/deportistas/${sofia.id}`);
  const card = page.getByRole("region", { name: "Documentos", exact: true });
  await expect(card).toContainText(medical.name);
  await expect(card.getByRole("button")).toHaveCount(0);
  await check(page, "entrenador");
  const [open] = await storedDocuments(client, sofia.id);
  const [closed] = await storedDocuments(client, luna.id);
  expect((await page.request.get(`/api/documentos/${open.id}`)).status()).toBe(200);
  expect((await page.request.get(`/api/documentos/${closed.id}`)).status()).toBe(404);

  // Another athlete neither.
  await page.context().clearCookies();
  await login(page, retire);
  expect((await page.request.get(`/api/documentos/${open.id}`)).status()).toBe(404);
});

test("she is told of a document that the academy asks for", async ({ page }) => {
  const name = `Aviso ${runSuffix()}`;
  created.push(name);
  await seedRequest(serviceClient(), "athlete", name);
  await login(page, accounts.sofia);
  await page.goto("/deportista/notificaciones");
  const notice = page
    .getByRole("region", { name: "Notificaciones", exact: true })
    .getByRole("listitem")
    .filter({ hasText: name });
  await expect(notice).toContainText("La academia te pide");
  await check(page, "aviso");
  await notice.getByRole("link").click();
  await expect(page).toHaveURL(/\/deportista\/documentos$/);
  await expect(row(page, { name })).toContainText("Pendiente");
});

test("retiring an athlete deletes her documents", async ({ page }) => {
  const client = serviceClient();
  const { admin, retire } = accounts;
  await seedDocument(client, retire.id, medical.id, retire.id);
  await seedDocument(client, retire.id, image.id, admin.id);
  await login(page, admin);
  await page.goto(`/admin/deportistas/${retire.id}`);
  await page.getByRole("link", { name: "Retirar a la deportista" }).click();
  const form = page.getByRole("form", { name: "Retirar deportista" });
  await form.getByLabel("Motivo", { exact: true }).selectOption({ index: 1 });
  await form.getByLabel("Escribe RETIRAR para confirmar", { exact: true }).fill("RETIRAR");
  await page.getByRole("button", { name: "Retirar deportista" }).click();
  await expect(page.getByText("La deportista quedó Retirada")).toBeVisible();
  expect(await storedDocuments(client, retire.id)).toEqual([]);
  await expect.poll(() => documentFiles(client, retire.id)).toEqual([]);
  await page.goto(`/admin/deportistas/${retire.id}?tab=documentos`);
  await expect(page.getByRole("note")).toContainText("sus documentos se eliminaron");
  await check(page, "retirada");
});

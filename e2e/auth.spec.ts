import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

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
 * Real login and route protection against a LOCAL Supabase (S4). Skipped when the
 * local env is not set (see e2e/support/local-supabase.ts for how to run it).
 * Set E2E_SCREENSHOT_DIR to save the post-login structure screenshots.
 */

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const HOME = { admin: "/admin", coach: "/entrenador", athlete: "/deportista" } as const;

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

// One worker runs this file in order, so the accounts are created once per worker.
test.describe.configure({ mode: "default" });

const suffix = runSuffix();
const LOCKOUT_USERNAME = `e2enadie${suffix}`;
const UNKNOWN_USERNAME = `e2enoexiste${suffix}`;
const SHARED_IP_USERNAMES = Array.from({ length: 6 }, (_, i) => `e2eipcompartida${i}${suffix}`);
let accounts: Record<"admin" | "coach" | "athlete" | "inactive", TestAccount>;

test.beforeAll(async () => {
  const client = serviceClient();
  const own = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eadmin${own}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2ecoach${own}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2eatleta${own}`, role: "athlete" }),
    inactive: await createAccount(client, {
      username: `e2einactiva${own}`,
      role: "athlete",
      status: "inactive",
    }),
  };
});

test.afterAll(async () => {
  if (!accounts) return;
  await cleanup(serviceClient(), Object.values(accounts), [
    LOCKOUT_USERNAME,
    UNKNOWN_USERNAME,
    ...SHARED_IP_USERNAMES,
  ]);
});

test.beforeEach(async ({ page }) => {
  // Own per-IP lockout bucket for every test (the app reads x-forwarded-for).
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
});

async function fillAndSubmit(page: Page, username: string, password: string) {
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
}

/** Submits and waits for the action to answer (the button stops being busy). */
async function submitLogin(page: Page, username: string, password: string) {
  await fillAndSubmit(page, username, password);
  await expect(page.getByRole("button", { name: "Ingresar" })).not.toHaveAttribute(
    "aria-busy",
    "true",
  );
}

async function loginAs(page: Page, account: TestAccount) {
  await page.goto("/login");
  await fillAndSubmit(page, account.username, account.password);
  await expect(page).toHaveURL(new RegExp(`${HOME[account.role]}$`));
}

const formAlert = (page: Page) => page.locator("form").getByRole("alert");

for (const role of ["admin", "coach", "athlete"] as const) {
  test(`${role} logs in and lands on ${HOME[role]} with the designed structure`, async ({
    page,
  }) => {
    const account = accounts[role];
    await loginAs(page, account);

    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menú de usuario" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    if (role === "coach") await expect(nav.getByText("Pagos")).toHaveCount(0);
    if (role === "athlete") await expect(nav.getByText("Próximamente")).toBeVisible();
    await expect(page.getByRole("main")).toBeEmpty();

    // The menu shows the username, never an email.
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    const menu = page.getByRole("dialog", { name: "Menú de usuario" });
    await expect(menu.getByText(account.username, { exact: true })).toBeVisible();
    await expect(menu.getByText(`${account.firstName} ${account.firstSurname}`)).toBeVisible();
    await expect(menu).not.toContainText("@");
  });
}

test("the generic error shows for a wrong password", async ({ page }) => {
  await page.goto("/login");
  await submitLogin(page, accounts.athlete.username, "0000000000");
  await expect(formAlert(page)).toHaveText("Usuario o contraseña incorrectos.");
  await expect(page).toHaveURL(/\/login$/);
});

test("the generic error shows for an unknown username", async ({ page }) => {
  await page.goto("/login");
  await submitLogin(page, UNKNOWN_USERNAME, "0000000000");
  await expect(formAlert(page)).toHaveText("Usuario o contraseña incorrectos.");
});

test("5 failed attempts lock the username with the minutes left", async ({ page }) => {
  await page.goto("/login");
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    await submitLogin(page, LOCKOUT_USERNAME, "0000000000");
    await expect(formAlert(page)).toHaveText("Usuario o contraseña incorrectos.");
  }
  await submitLogin(page, LOCKOUT_USERNAME, "0000000000");
  await expect(formAlert(page)).toHaveText(
    "Demasiados intentos. Intenta de nuevo en 15 minutos.",
  );
  // From another IP the username stays locked.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await submitLogin(page, LOCKOUT_USERNAME, "0000000000");
  await expect(formAlert(page)).toHaveText(
    "Demasiados intentos. Intenta de nuevo en 15 minutos.",
  );
});

test("6 failures from one IP with different usernames do not lock the IP (limit 30, S5)", async ({
  page,
}) => {
  await page.goto("/login");
  for (const username of SHARED_IP_USERNAMES) {
    await submitLogin(page, username, "0000000000");
    await expect(formAlert(page)).toHaveText("Usuario o contraseña incorrectos.");
  }
});

test("an inactive account gets the inactive message and no session", async ({ page }) => {
  await page.goto("/login");
  await submitLogin(page, accounts.inactive.username, accounts.inactive.password);
  await expect(formAlert(page)).toHaveText("Tu cuenta no está activa. Escríbenos por WhatsApp.");
  await page.goto("/deportista");
  await expect(page).toHaveURL(/\/login$/);
});

test("unauthenticated /admin goes to /login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});

test("an expired session on a private route shows the designed page", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([
    { name: "sb-127-auth-token", value: "base64-e30", url: baseURL ?? "http://localhost:3000" },
  ]);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/sesion-expirada$/);
  await expect(page.getByRole("heading", { level: 1, name: "Tu sesión expiró" })).toBeVisible();
  await page.getByRole("link", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("an athlete visiting /admin is sent to her home", async ({ page }) => {
  await loginAs(page, accounts.athlete);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/deportista$/);
});

test("a signed-in user visiting /login is sent to her home", async ({ page }) => {
  await loginAs(page, accounts.coach);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/entrenador$/);
});

test("Cerrar sesión asks for confirmation and returns to /login", async ({ page }) => {
  await loginAs(page, accounts.admin);
  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();

  const confirm = page.getByRole("alertdialog", { name: "¿Cerrar sesión?" });
  await expect(confirm).toContainText(
    "Tendrás que volver a ingresar con tu usuario para ver tu información.",
  );
  await confirm.getByRole("button", { name: "Cancelar" }).click();
  await expect(confirm).toBeHidden();
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
});

for (const width of [390, 1440] as const) {
  test.describe(`post-login structure at ${width}px`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

    for (const role of ["admin", "coach", "athlete"] as const) {
      test(`${role} has no WCAG 2.2 AA axe violations (structure, menu, confirmation)`, async ({
        page,
      }) => {
        await loginAs(page, accounts[role]);
        await expect(page.getByRole("button", { name: "Menú de usuario" })).toBeVisible();
        if (width === 1440 && role === "admin") {
          await expect(page.getByText(`Rol: `)).toBeVisible();
          await expect(
            page.getByText(`${accounts[role].firstName} ${accounts[role].firstSurname}`),
          ).toBeVisible();
        }

        const dir = process.env.E2E_SCREENSHOT_DIR;
        if (dir) await page.screenshot({ path: `${dir}/latinpro-auth-${role}-${width}.png` });

        expect(
          (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
        ).toEqual([]);

        await page.getByRole("button", { name: "Menú de usuario" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        if (dir) {
          await page.screenshot({ path: `${dir}/latinpro-auth-${role}-${width}-menu.png` });
        }
        expect(
          (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
        ).toEqual([]);

        await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
        await expect(page.getByRole("alertdialog")).toBeVisible();
        if (dir) {
          await page.screenshot({ path: `${dir}/latinpro-auth-${role}-${width}-logout.png` });
        }
        expect(
          (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
        ).toEqual([]);
      });
    }
  });
}

/*
 * Tablet/desktop side rail: one sidebar in two states (ADR-0036), compact 104 px on
 * tablet and expanded 272 px on desktop, with every item of the "Admin | Entrenador |
 * Deportista · tablet|escritorio · *" artboards shown with its icon and visible label
 * in both states, the current Inicio as a blue pill. Coach and athlete: 40 px avatar,
 * no account card; admin keeps its header and the "Rol: …" card on desktop.
 */
/** Computed color painted on a 1 px canvas, as [r, g, b, a] (Tailwind emits oklab). */
async function paintedColor(locator: Locator, property: "backgroundColor" | "color") {
  return locator.evaluate((element, prop) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { colorSpace: "srgb" });
    if (!context) throw new Error("no 2d context");
    context.fillStyle = getComputedStyle(element)[prop];
    context.fillRect(0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  }, property);
}

const RAIL = {
  admin: {
    items: [
      "Inicio",
      "Deportistas",
      "Pagos",
      "Horarios",
      "Entrenadores",
      "Paquetes",
      "Personalizados",
      "Documentos",
      "Asistencia",
      "Configuración",
    ],
  },
  coach: { items: ["Inicio", "Asistencia", "Deportistas", "Agenda"] },
  athlete: { items: ["Inicio", "Mis clases", "Pagos", "Mi plan", "Torneos"] },
} as const;

for (const [width, height, railWidth] of [
  [768, 1024, 104],
  [1440, 900, 272],
] as const) {
  test.describe(`side rail at ${width}px`, () => {
    test.use({ viewport: { width, height } });

    for (const role of ["admin", "coach", "athlete"] as const) {
      test(`${role} sees the designed rail with Inicio current and no axe violations`, async ({
        page,
      }) => {
        await loginAs(page, accounts[role]);

        const rail = page.getByRole("complementary", { name: "Navegación lateral" });
        await expect(rail).toBeVisible();
        expect((await rail.boundingBox())?.width).toBe(railWidth);

        const nav = rail.getByRole("navigation", { name: "Navegación principal" });
        const railBox = await rail.boundingBox();
        const items = nav.getByRole("listitem");
        await expect(items).toHaveCount(RAIL[role].items.length);
        for (const [index, label] of RAIL[role].items.entries()) {
          const item = items.nth(index);
          const text = item.getByText(label, { exact: true });
          await expect(text).toBeVisible();
          await expect(item.locator("svg")).toHaveCount(1);
          await expect(item.locator("svg")).toBeVisible();
          // The label is painted inside the rail (not clipped or hidden).
          const box = await text.boundingBox();
          expect(box && railBox && box.x >= railBox.x).toBe(true);
          expect(box && railBox && box.x + box.width <= railBox.x + railBox.width).toBe(true);
          expect(box && railBox && box.y + box.height <= railBox.y + railBox.height).toBe(true);
        }
        await expect(nav.getByText("Más", { exact: true })).toHaveCount(0);
        const inicio = nav.getByRole("link", { name: "Inicio" });
        await expect(inicio).toHaveAttribute("aria-current", "page");
        // Blue-filled pill of the design: rgba(0, 102, 255, 0.3) with white text.
        // (±2 per channel: oklab -> sRGB and 8-bit alpha rounding).
        const pill = await paintedColor(inicio, "backgroundColor");
        [0, 102, 255, 77].forEach((channel, i) => expect(Math.abs(pill[i] - channel)).toBeLessThanOrEqual(2));
        expect(await paintedColor(inicio, "color")).toEqual([255, 255, 255, 255]);

        if (role === "coach") await expect(nav.getByText("Pagos")).toHaveCount(0);
        if (role === "athlete") {
          const torneos = nav.getByRole("link", { name: "Torneos, Próximamente" });
          await expect(torneos).toHaveAttribute("aria-disabled", "true");
          await expect(torneos.getByText("Próximamente")).toBeVisible();
        }

        // The mobile bottom bar is hidden (only the rail navigation is exposed) and
        // there is no role switching.
        await expect(page.getByRole("navigation", { name: "Navegación principal" })).toHaveCount(1);
        await expect(page.getByText(/otro rol|cambiar de rol/i)).toHaveCount(0);

        const avatar = page.getByRole("button", { name: "Menú de usuario" });
        await expect(avatar).toBeVisible();
        if (role === "admin") {
          const card = page.getByText("Rol: admin");
          if (width === 1440) await expect(card).toBeVisible();
          else await expect(card).toBeHidden();
        } else {
          // Coach and athlete: no account card, 40 px avatar.
          await expect(page.getByText("Rol: ")).toHaveCount(0);
          const box = await avatar.boundingBox();
          expect([box?.width, box?.height]).toEqual([40, 40]);
        }
        await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
        await expect(page.getByRole("main")).toBeEmpty();

        const dir = process.env.E2E_SCREENSHOT_DIR;
        if (dir) await page.screenshot({ path: `${dir}/latinpro-rail-impl-${role}-${width}.png` });

        expect(
          (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
        ).toEqual([]);
      });
    }
  });
}

test("the session expired page has no WCAG 2.2 AA axe violations", async ({ page }) => {
  await page.goto("/sesion-expirada");
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-auth-expired-1280.png` });
  expect(
    (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
  ).toEqual([]);
});

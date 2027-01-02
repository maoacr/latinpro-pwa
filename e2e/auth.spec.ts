import AxeBuilder from "@axe-core/playwright";
import { type Locator, type Page, expect, test } from "@playwright/test";

import { watchAlerts } from "./support/alerts";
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

/** Title of each "Inicio" and what it shows for the accounts of this suite, which have no data. */
const HOME_SCREEN = {
  admin: { title: "Inicio", text: "Resumen de la academia hoy." },
  coach: { title: "Hoy", text: "No tienes clases hoy" },
  athlete: { title: "Inicio", text: "Aún no tienes un plan" },
} as const;

const formAlert = (page: Page) => page.locator("form").getByRole("alert");

for (const role of ["admin", "coach", "athlete"] as const) {
  test(`${role} logs in and lands on ${HOME[role]} with the designed structure`, async ({
    page,
  }) => {
    const account = accounts[role];
    await loginAs(page, account);

    await expect(page.getByRole("heading", { level: 1, name: HOME_SCREEN[role].title })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menú de usuario" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await expect(nav.getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    if (role === "coach") await expect(nav.getByText("Pagos")).toHaveCount(0);
    // No tournaments yet (owner decision L90).
    await expect(nav.getByText("Torneos")).toHaveCount(0);
    await expect(page.getByRole("main").getByText(HOME_SCREEN[role].text)).toBeVisible();

    // The menu shows the username, never an email.
    await page.getByRole("button", { name: "Menú de usuario" }).click();
    const menu = page.getByRole("dialog", { name: "Menú de usuario" });
    await expect(menu.getByText(account.username, { exact: true })).toBeVisible();
    await expect(menu.getByText(`${account.firstName} ${account.firstSurname}`)).toBeVisible();
    await expect(menu).not.toContainText("@");
  });
}

test("a correct login shows no error on the way, and nothing stays in the form after signing out", async ({ page }) => {
  const alertsSeen = await watchAlerts(page);
  await loginAs(page, accounts.coach);
  await expect(page.getByRole("heading", { level: 1, name: HOME_SCREEN.coach.title })).toBeVisible();
  expect(await alertsSeen()).toEqual([]);

  await page.getByRole("button", { name: "Menú de usuario" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Usuario", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
  await expect(page.getByRole("button", { name: "Ingresar" })).toBeEnabled();
});

test("without connection the login says so and she can try again", async ({ page }) => {
  await page.goto("/login");
  await page.route("**/login", (route) =>
    route.request().method() === "POST" ? route.abort("internetdisconnected") : route.fallback(),
  );
  await submitLogin(page, accounts.coach.username, accounts.coach.password);
  await expect(formAlert(page)).toHaveText("No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.");
  await page.unroute("**/login");
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/entrenador$/);
});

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
        // No account card for any role: the account lives in the menu (owner decision L53).
        await expect(page.getByText("Rol: ")).toHaveCount(0);

        const dir = process.env.E2E_SCREENSHOT_DIR;
        if (dir) await page.screenshot({ path: `${dir}/latinpro-auth-${role}-${width}.png` });

        // Next.js streams the <title> in, also after router.refresh(): wait for it.
        await expect(page).toHaveTitle(/\S/);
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
 * tablet and expanded 240 px on desktop, with every item of the "Admin | Entrenador |
 * Deportista · tablet|escritorio · *" artboards shown with its icon and visible label
 * in both states, the current Inicio as a blue pill. Every role (admin too, owner
 * decision L53): rail rounded 20 px on the right, the 40 px icon logo (no wordmark), the
 * 28 px title in the line of the 40 px avatar (ADR-0042), no account card.
 */
/** Computed color painted on a 1 px canvas, as [r, g, b, a] (Tailwind emits oklab). */
async function paintedColor(
  locator: Locator,
  property: "backgroundColor" | "color" | "borderTopColor",
) {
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
  coach: { items: ["Inicio", "Asistencia", "Deportistas", "Agenda", "Documentos"] },
  athlete: { items: ["Inicio", "Mis clases", "Pagos", "Mi plan", "Documentos"] },
} as const;

for (const [width, height, railWidth, padding] of [
  [768, 1024, 104, 20],
  [1440, 900, 240, 24],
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

        // The mobile bottom bar is hidden (only the rail navigation is exposed) and
        // there is no role switching.
        await expect(page.getByRole("navigation", { name: "Navegación principal" })).toHaveCount(1);
        await expect(page.getByText(/otro rol|cambiar de rol/i)).toHaveCount(0);

        // Rail shape: full glass border, rounded 20 px on the right only.
        const radii = await rail.evaluate((element) => {
          const style = getComputedStyle(element);
          return [
            style.borderTopLeftRadius,
            style.borderTopRightRadius,
            style.borderBottomRightRadius,
            style.borderBottomLeftRadius,
            style.borderLeftWidth,
            style.borderTopWidth,
          ];
        });
        expect(radii).toEqual(["0px", "20px", "20px", "0px", "1px", "1px"]);
        // Logo: only the 40 px icon (no wordmark), above the navigation.
        const logo = rail.getByRole("img");
        await expect(logo).toHaveCount(1);
        await expect(logo).toHaveAttribute("src", /latinpro-icon/);
        const logoBox = await logo.boundingBox();
        expect([logoBox?.width, logoBox?.height]).toEqual([40, 40]);

        // No account card; the 40 px avatar is on the right, in the line of the 28 px title.
        await expect(page.getByText("Rol: ")).toHaveCount(0);
        const avatar = page.getByRole("button", { name: "Menú de usuario" });
        await expect(avatar).toBeVisible();
        const avatarBox = await avatar.boundingBox();
        expect([avatarBox?.width, avatarBox?.height]).toEqual([40, 40]);
        expect(avatarBox && avatarBox.x + avatarBox.width).toBe(width - padding);
        expect(avatarBox?.y).toBe(padding + 2);
        const title = page.getByRole("heading", { level: 1, name: HOME_SCREEN[role].title });
        await expect(title).toBeVisible();
        const titleBox = await title.boundingBox();
        expect(titleBox?.x).toBe(railWidth + padding);
        const middle = (box: typeof titleBox) => (box ? box.y + box.height / 2 : NaN);
        expect(Math.abs(middle(titleBox) - middle(avatarBox))).toBeLessThanOrEqual(1);
        await expect(title).toHaveCSS("font-size", "28px");
        await expect(page.getByRole("main").getByText(HOME_SCREEN[role].text)).toBeVisible();

        const dir = process.env.E2E_SCREENSHOT_DIR;
        if (dir) await page.screenshot({ path: `${dir}/latinpro-rail-impl-${role}-${width}.png` });

        expect(
          (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
        ).toEqual([]);
      });
    }
  });
}

/*
 * Mobile (390 px). Every role follows its "Admin | Entrenador | Deportista · movil · *"
 * artboards (owner decisions L53, L55): header with the 36 px icon logo on the left and
 * the 40 px avatar on the right (padding 16 px), the 24 px title below it, and the bottom
 * bar inset 16 px at the sides with the role's items, the current one as the blue pill. Admin: Inicio,
 * Deportistas, Pagos, Horarios and Más, which opens the "Estructura movil mas" list.
 */
async function expectMobileHeader(page: Page) {
  await expect(page.getByRole("complementary", { name: "Navegación lateral" })).toBeHidden();
  await expect(page.getByText("Rol: ")).toHaveCount(0);

  const logo = page.getByRole("banner").getByRole("img", { name: "Latin Pro" });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute("src", /latinpro-icon/);
  expect(await logo.boundingBox()).toMatchObject({ x: 16, width: 36, height: 36 });

  const avatar = page.getByRole("button", { name: "Menú de usuario" });
  const avatarBox = await avatar.boundingBox();
  expect(avatarBox).toMatchObject({ x: 390 - 16 - 40, y: 12, width: 40, height: 40 });
  // Neutral glass circle: border white 18 %, fill white 6 %, icon #F4F8FF.
  const circle = avatar.locator("span");
  expect(await paintedColor(circle, "borderTopColor")).toEqual([255, 255, 255, 46]);
  expect(await paintedColor(circle, "backgroundColor")).toEqual([255, 255, 255, 15]);
  expect(await paintedColor(circle, "color")).toEqual([244, 248, 255, 255]);
}

/** Blue-filled pill of the design: rgba(0, 102, 255, 0.3) with white text (±2). */
async function expectPill(link: Locator) {
  await expect(link).toHaveAttribute("aria-current", "page");
  const pill = await paintedColor(link, "backgroundColor");
  [0, 102, 255, 77].forEach((channel, i) => expect(Math.abs(pill[i] - channel)).toBeLessThanOrEqual(2));
  expect(await paintedColor(link, "color")).toEqual([255, 255, 255, 255]);
}

test.describe("mobile structure at 390px", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("admin sees the designed header, title and bottom bar with no axe violations", async ({
    page,
  }) => {
    await loginAs(page, accounts.admin);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    await expectMobileHeader(page);

    const title = page.getByRole("heading", { level: 1, name: "Inicio" });
    const titleBox = await title.boundingBox();
    expect(titleBox).toMatchObject({ x: 16, y: 12 + 40 + 12 });
    await expect(title).toHaveCSS("font-size", "24px");
    await expect(page.getByRole("main").getByText(HOME_SCREEN.admin.text)).toBeVisible();

    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await expect(nav).toBeVisible();
    expect(await nav.boundingBox()).toEqual({ x: 16, y: 844 - 8 - 64, width: 358, height: 64 });
    const items = nav.getByRole("listitem");
    await expect(items).toHaveText(["Inicio", "Deportistas", "Pagos", "Horarios", "Más"]);
    for (let index = 0; index < 5; index += 1) {
      await expect(items.nth(index).locator("svg")).toHaveCount(1);
      await expect(items.nth(index).getByText(/\S/)).toHaveCSS("font-size", "12px");
    }
    // Horarios uses the calendar icon of the design.
    await expect(items.nth(3).locator("svg rect")).toHaveCount(1);

    await expectPill(nav.getByRole("link", { name: "Inicio" }));
    await expect(nav.getByRole("link", { name: "Más" })).not.toHaveAttribute("aria-current");

    if (dir) await page.screenshot({ path: `${dir}/latinpro-mob-impl-admin-390.png` });
    expect(
      (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
    ).toEqual([]);

    await nav.getByRole("link", { name: "Deportistas" }).click();
    await expect(page).toHaveURL(/\/admin\/deportistas$/);
    const deportistas = nav.getByRole("link", { name: "Deportistas" });
    await expect(deportistas).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name: "Deportistas" })).toBeVisible();
    if (dir) await page.screenshot({ path: `${dir}/latinpro-mob-impl-admin-390-deportistas.png` });
  });

  test("admin 'Más' opens the 'Estructura movil mas' list and signs out from it", async ({
    page,
  }) => {
    await loginAs(page, accounts.admin);
    const dir = process.env.E2E_SCREENSHOT_DIR;
    const nav = page.getByRole("navigation", { name: "Navegación principal" });

    await nav.getByRole("link", { name: "Más" }).click();
    await expect(page).toHaveURL(/\/admin\/mas$/);
    await expect(page.getByRole("heading", { level: 1, name: "Más" })).toBeVisible();
    await expectPill(nav.getByRole("link", { name: "Más" }));
    await expect(nav.getByRole("link", { name: "Inicio" })).not.toHaveAttribute("aria-current");

    const list = page.getByRole("main").getByRole("list", { name: "Más" });
    const rows = list.getByRole("listitem");
    await expect(rows).toHaveText([
      "Entrenadores",
      "Paquetes",
      "Personalizados",
      "Documentos",
      "Asistencia",
      "Configuración",
      "Mi cuenta",
      "Cerrar sesión",
    ]);
    const built: Record<string, string> = {
      Entrenadores: "/admin/entrenadores",
      Paquetes: "/admin/paquetes",
      Personalizados: "/admin/personalizados",
      Documentos: "/admin/documentos",
      Asistencia: "/admin/asistencia",
      "Configuración": "/admin/configuracion",
      "Mi cuenta": "/admin/mi-cuenta",
    };
    for (let index = 0; index < 7; index += 1) {
      const row = rows.nth(index).getByRole("link");
      await expect(row).toHaveAttribute("href", built[(await rows.nth(index).textContent())?.trim() ?? ""]);
      await expect(row).not.toHaveAttribute("aria-disabled");
      expect((await row.boundingBox())?.height).toBeCloseTo(48, 0);
      await expect(row).toHaveCSS("font-size", "15px");
    }
    const card = list.locator("..");
    expect(await card.boundingBox()).toMatchObject({ x: 16, width: 358 });
    await expect(card).toHaveCSS("border-top-left-radius", "20px");
    const logout = list.getByRole("button", { name: "Cerrar sesión" });
    // Danger text #FF8A95 (±2).
    const danger = await paintedColor(logout, "color");
    [255, 138, 149, 255].forEach((channel, i) =>
      expect(Math.abs(danger[i] - channel)).toBeLessThanOrEqual(2),
    );

    if (dir) await page.screenshot({ path: `${dir}/latinpro-mob-impl-admin-390-mas.png` });
    expect(
      (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
    ).toEqual([]);

    await logout.click();
    const confirm = page.getByRole("alertdialog", { name: "¿Cerrar sesión?" });
    await expect(confirm).toContainText(
      "Tendrás que volver a ingresar con tu usuario para ver tu información.",
    );
    if (dir) await page.screenshot({ path: `${dir}/latinpro-mob-impl-admin-390-mas-logout.png` });
    expect(
      (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
    ).toEqual([]);
    await confirm.getByRole("button", { name: "Cancelar" }).click();
    await expect(confirm).toBeHidden();
    await expect(page).toHaveURL(/\/admin\/mas$/);

    await logout.click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

  const MOBILE = {
    coach: { items: ["Inicio", "Asistencia", "Deportistas", "Agenda", "Documentos"] },
    athlete: { items: ["Inicio", "Mis clases", "Pagos", "Mi plan", "Documentos"] },
  } as const;

  for (const role of ["coach", "athlete"] as const) {
    test(`${role} sees the '· movil · *' header, title and bottom bar with no axe violations`, async ({
      page,
    }) => {
      await loginAs(page, accounts[role]);
      await expectMobileHeader(page);

      const title = page.getByRole("heading", { level: 1, name: HOME_SCREEN[role].title });
      expect(await title.boundingBox()).toMatchObject({ x: 16, y: 12 + 40 + 12 });
      await expect(title).toHaveCSS("font-size", "24px");
      await expect(page.getByRole("main").getByText(HOME_SCREEN[role].text)).toBeVisible();

      const nav = page.getByRole("navigation", { name: "Navegación principal" });
      expect(await nav.boundingBox()).toEqual({ x: 16, y: 844 - 8 - 64, width: 358, height: 64 });
      const items = nav.getByRole("listitem");
      await expect(items).toHaveText([...MOBILE[role].items]);
      for (const [index, label] of MOBILE[role].items.entries()) {
        await expect(items.nth(index).locator("svg")).toHaveCount(1);
        const text = items.nth(index).getByText(label, { exact: true });
        await expect(text).toHaveCSS("font-size", "12px");
        // Painted inside the bar.
        const box = await items.nth(index).boundingBox();
        expect(box && box.x >= 16 && box.x + box.width <= 16 + 358).toBe(true);
      }
      await expectPill(nav.getByRole("link", { name: "Inicio" }));

      if (role === "coach") await expect(nav.getByText("Pagos")).toHaveCount(0);

      const dir = process.env.E2E_SCREENSHOT_DIR;
      if (dir) await page.screenshot({ path: `${dir}/latinpro-mob-impl-${role}-390.png` });
      // The title streams in after the content.
      await expect(page).toHaveTitle(/\S/);
      expect(
        (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
      ).toEqual([]);

      // Five labels also fit the narrow phones: whole, in one line, inside the bar and apart.
      for (const width of [375, 360, 344, 320]) {
        await page.setViewportSize({ width, height: 700 });
        const bar = await nav.boundingBox();
        if (!bar) throw new Error("The bar must be visible");
        const boxes = await items.evaluateAll((elements) =>
          elements.map((element) => {
            const item = element.getBoundingClientRect();
            const text = element.querySelector("span:last-child")?.getBoundingClientRect() ?? new DOMRect();
            return { left: item.left, right: item.right, text: { left: text.left, right: text.right, height: text.height } };
          }),
        );
        boxes.forEach(({ left, right, text }, index) => {
          expect(text.left).toBeGreaterThanOrEqual(left - 0.5);
          expect(text.right).toBeLessThanOrEqual(right + 0.5);
          expect(text.height).toBeLessThan(20);
          expect(left).toBeGreaterThanOrEqual(index > 0 ? boxes[index - 1].right : bar.x + 4);
          // Enough space not to read two labels as one word.
          if (index > 0) expect(text.left - boxes[index - 1].text.right).toBeGreaterThanOrEqual(5);
          expect(right).toBeLessThanOrEqual(bar.x + bar.width - 4);
        });
      }
    });
  }
});

test.describe("admin 'Más' from tablet up", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("/admin/mas goes to /admin (the rail lists every section)", async ({ page }) => {
    await loginAs(page, accounts.admin);
    await page.goto("/admin/mas");
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
  });
});

test("the session expired page has no WCAG 2.2 AA axe violations", async ({ page }) => {
  await page.goto("/sesion-expirada");
  const dir = process.env.E2E_SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/latinpro-auth-expired-1280.png` });
  expect(
    (await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze()).violations,
  ).toEqual([]);
});

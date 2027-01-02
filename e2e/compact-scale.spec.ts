import { type Page, expect, test } from "@playwright/test";

import { ROLE_HOME } from "../src/lib/auth/roles";
import { addMonths, bogotaMonth } from "../src/lib/payments/month";
import { enrollAthlete } from "./support/athletes";
import { type Role, type TestAccount, cleanup, createAccount, localSupabaseSkipReason, randomIp, runSuffix, serviceClient } from "./support/local-supabase";
import { giveCredits } from "./support/personalized";
import { type Finding, scaleFindings } from "./support/scale";

/*
 * The compact scale on real screens (docs ADR-0042), against a LOCAL Supabase (skipped when the
 * local env is not set, see support/local-supabase.ts): small to look at and never small to press.
 *
 * 320 px is also a screen of 1280 px at a zoom of 400 %, and 640 px at 200 % (WCAG 1.4.10 and 1.4.4).
 */

const SCREENS: Record<Role, readonly string[]> = {
  admin: [
    "/admin",
    "/admin/deportistas",
    "/admin/deportistas/nueva",
    "/admin/pagos",
    "/admin/horarios",
    "/admin/horarios/nuevo",
    "/admin/horarios/academia",
    "/admin/entrenadores",
    "/admin/paquetes",
    "/admin/documentos",
    "/admin/personalizados",
    "/admin/personalizados/agendar",
    "/admin/notificaciones",
    "/admin/asistencia",
    "/admin/configuracion",
    "/admin/configuracion/auditoria",
    "/admin/mi-cuenta",
  ],
  coach: ["/entrenador", "/entrenador/notificaciones", "/entrenador/asistencia", "/entrenador/agenda", "/entrenador/deportistas", "/entrenador/documentos", "/entrenador/mi-cuenta"],
  athlete: ["/deportista", "/deportista/clases", "/deportista/clases/personalizadas", "/deportista/clases/personalizadas/agendar", "/deportista/notificaciones", "/deportista/pagos", "/deportista/plan", "/deportista/documentos", "/deportista/mi-cuenta", "/deportista/mi-cuenta/contacto"],
};

const WIDTHS = [320, 390, 640, 768, 1280];

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<Role, TestAccount>;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2escaleadmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2escalecoach${suffix}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2escaleathlete${suffix}`, role: "athlete" }),
  };
  await enrollAthlete(client, accounts.athlete.id, { modality: "competitive", level: 3 });
  // Without credits "Agendar clase" leads to another screen.
  await giveCredits(client, accounts.athlete, addMonths(bogotaMonth(), 1), 1);
});

test.afterAll(async () => {
  await cleanup(serviceClient(), Object.values(accounts ?? {}));
});

async function login(page: Page, { username, password, role }: TestAccount) {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": randomIp() });
  await page.goto("/login");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(new RegExp(`${ROLE_HOME[role]}$`));
}

for (const role of ["admin", "coach", "athlete"] as const) {
  test(`${role}: 44 px to press, 16 px in the fields of a phone, and nothing sticks out`, async ({ page }) => {
    test.slow();
    await login(page, accounts[role]);
    for (const path of SCREENS[role]) {
      await page.goto(path);
      await expect(page.locator("main").getByRole("status", { name: "Cargando" })).toHaveCount(0);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const found: Finding[] = await page.evaluate(scaleFindings);
        expect.soft(found, `${path} at ${width} px`).toEqual([]);
      }
    }
  });
}

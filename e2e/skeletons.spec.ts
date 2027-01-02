import { readdirSync } from "node:fs";

import { type Page, expect, test } from "@playwright/test";

import { ROLE_HOME } from "../src/lib/auth/roles";
import { addMonths, bogotaMonth } from "../src/lib/payments/month";
import { enrollAthlete } from "./support/athletes";
import { createClassToday } from "./support/attendance";
import { type Role, type TestAccount, cleanup, createAccount, localSupabaseSkipReason, randomIp, runSuffix, serviceClient } from "./support/local-supabase";
import { giveCredits } from "./support/personalized";
import { difference, placeSkeleton, shapeOf } from "./support/shape";

/*
 * The answer to a tap (log L106) against a LOCAL Supabase (skipped when the local env is not set,
 * see support/local-supabase.ts): each screen sends first a skeleton with its own shape, and what a
 * link asks for ahead of the tap never has data of anybody.
 *
 * The pages come from src/app, so a new one is looked at without adding it here. Those with an id
 * in their address are not, but src/components/loading/skeletons.test.tsx asks them for a skeleton.
 */

const LOADING = "Cargando";
const NEXT_MONTH = addMonths(bogotaMonth(), 1);
const AREAS: Record<Role, string> = { admin: "admin", coach: "entrenador", athlete: "deportista" };
/** Forms with nothing to read, and a menu: they arrive whole. */
const WITHOUT_DATA = new Set(["/admin/mas", "/admin/configuracion/cuentas/nueva", "/admin/entrenadores/nuevo"]);
/** What only shows with enough data: her levels to filter by. */
const MAY_LACK: Record<string, string[]> = { "/entrenador/deportistas": ["tabs"] };

const pagesOf = (role: Role) =>
  readdirSync(`src/app/${AREAS[role]}`, { recursive: true, encoding: "utf8" })
    .map((file) => `/${AREAS[role]}/${file.replaceAll("\\", "/")}`)
    .filter((file) => file.endsWith("/page.tsx") && !file.includes("["))
    .map((file) => file.slice(0, -"/page.tsx".length))
    .filter((path) => !WITHOUT_DATA.has(path))
    .sort();

const skipReason = localSupabaseSkipReason();
test.skip(skipReason !== null, skipReason ?? "");

let accounts: Record<Role, TestAccount>;

test.beforeAll(async () => {
  const client = serviceClient();
  const suffix = runSuffix();
  accounts = {
    admin: await createAccount(client, { username: `e2eskeladmin${suffix}`, role: "admin" }),
    coach: await createAccount(client, { username: `e2eskelcoach${suffix}`, role: "coach" }),
    athlete: await createAccount(client, { username: `e2eskelathlete${suffix}`, role: "athlete" }),
  };
  await enrollAthlete(client, accounts.athlete.id, { modality: "competitive", level: 3 });
  // With nothing to show, a calendar and a list of athletes only say so.
  const { coach, athlete } = accounts;
  await createClassToday(client, { name: `Forma ${suffix}`, coach, athletes: [athlete], startsAt: "05:00", endsAt: "06:00" });
  // Without credits "Agendar clase" leads to another screen.
  await giveCredits(client, athlete, NEXT_MONTH, 1);
});

test.afterAll(async () => {
  if (!accounts) return;
  const client = serviceClient();
  const { error } = await client.from("groups").delete().eq("coach_id", accounts.coach.id);
  if (error) throw new Error(`groups cleanup: ${error.message}`);
  await cleanup(client, Object.values(accounts));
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
  test(`${role}: each skeleton has the shape of its screen`, async ({ page }) => {
    test.slow();
    await login(page, accounts[role]);
    for (const path of pagesOf(role)) {
      await test.step(path, async () => {
        await page.goto(path);
        await expect(page.locator("main").getByRole("status", { name: LOADING })).toHaveCount(0);
        const screen = await page.evaluate(shapeOf, "main");
        const place = await page.evaluate(placeSkeleton, LOADING);
        expect.soft(place, `${path}: no skeleton`).not.toBeNull();
        if (!place) return;
        const skeleton = await page.evaluate(shapeOf, place);
        expect.soft(difference(screen, skeleton, MAY_LACK[path]), path).toBeNull();
      });
    }
  });
}

test("what a link asks for ahead has no data, and nothing else opens without a session", async ({ request }) => {
  const ahead = { rsc: "1", "next-router-prefetch": "1", "next-router-segment-prefetch": "/_full" };
  const { firstName } = accounts.athlete;
  // Next sends each one first to an address with the hash of its headers; the client follows it.
  const anyone = await request.get("/admin/deportistas", { headers: ahead });
  expect(anyone.status()).toBe(200);
  const sent = await anyone.text();
  expect(sent).toContain(LOADING);
  expect(sent).not.toContain(firstName);

  for (const missing of Object.keys(ahead)) {
    const headers = Object.fromEntries(Object.entries(ahead).filter(([name]) => name !== missing));
    const answer = await request.get("/admin/deportistas", { headers });
    expect(new URL(answer.url()).pathname, `without ${missing}`).toMatch(/^\/(login|sesion-expirada)$/);
  }
});

test("a filter answers the tap before its data arrives", async ({ page }) => {
  await login(page, accounts.admin);
  await page.goto("/admin/pagos");
  const filter = page.getByRole("link", { name: "Confirmados" });
  await expect(filter).toBeVisible();

  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await page.route(/\/admin\/pagos\?/, async (route) => {
    await held;
    await route.continue();
  });
  await filter.click();
  await expect(page.locator(".lp-progress[data-busy]")).toBeAttached();
  await expect(filter.locator("[data-pending]")).toBeAttached();
  arrive();
  await expect(filter).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".lp-progress[data-busy]")).toHaveCount(0);
});

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const WHATSAPP = "https://wa.me/573232940600";

const viewports = [
  { name: "mobile", width: 390, height: 844, stickyBar: true },
  { name: "desktop", width: 1440, height: 900, stickyBar: false },
] as const;

for (const viewport of viewports) {
  test.describe(`landing at ${viewport.width}x${viewport.height} (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("shows the hero heading and the WhatsApp call to action", async ({
      page,
    }) => {
      await page.goto("/");

      await expect(
        page.getByRole("heading", { level: 1, name: /cada uno tiene un propósito/i }),
      ).toBeVisible();
      await expect(page.getByText("Gimnasia artística y porrismo en Fusagasugá")).toBeVisible();

      const cta = page.getByRole("link", { name: /Escríbenos por WhatsApp/ });
      await expect(cta).toBeVisible();
      await expect(cta).toHaveAttribute("href", WHATSAPP);
    });

    test(`sticky quick-actions bar is ${viewport.stickyBar ? "visible" : "hidden"}`, async ({
      page,
    }) => {
      await page.goto("/");
      const bar = page.getByRole("complementary", { name: "Acciones rápidas" });

      if (viewport.stickyBar) {
        await expect(bar).toBeVisible();
        await expect(
          bar.getByRole("link", { name: /Consultar por WhatsApp/ }),
        ).toHaveAttribute("href", WHATSAPP);
        await expect(bar.getByRole("link", { name: "Ingresar" })).toHaveAttribute(
          "href",
          "/login",
        );
        await expect(bar).toHaveCSS("position", "fixed");
      } else {
        await expect(bar).toBeHidden();
      }
    });

    test("navbar reaches the landing sections and the login", async ({ page }) => {
      await page.goto("/");
      const nav = page.getByRole("navigation", { name: "Principal" });

      if (viewport.name === "mobile") {
        const toggle = nav.getByRole("button", { name: "Menú" });
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await toggle.click();
        await expect(toggle).toHaveAttribute("aria-expanded", "true");
      }

      for (const [label, id] of [
        ["Historia", "historia"],
        ["Programas", "programas"],
        ["Familias", "familias"],
      ] as const) {
        await expect(nav.getByRole("link", { name: label })).toBeVisible();
        await expect(page.locator(`section#${id}`)).toHaveCount(1);
      }
      await expect(nav.getByRole("link", { name: "Ingresar" })).toHaveAttribute(
        "href",
        "/login",
      );
    });

    test("has no WCAG 2.2 AA axe violations", async ({ page }) => {
      await page.goto("/");

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_22_AA_TAGS)
        .analyze();

      expect(results.violations).toEqual([]);
    });
  });
}

test.describe("motion preferences", () => {
  test("with reduced motion the hero text is static and no pause control is offered", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(page.locator(".lp-caret")).toHaveCSS("animation-name", "none");
    await expect(page.getByRole("button", { name: "Pausar textos" })).toBeHidden();
  });

  test("'Pausar textos' stops the blinking caret (WCAG 2.2.2)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");

    const caret = page.locator(".lp-caret");
    await expect(caret).toHaveCSS("animation-play-state", "running");

    const pause = page.getByRole("button", { name: "Pausar textos" });
    await pause.click();
    await expect(pause).toHaveAttribute("aria-pressed", "true");
    await expect(caret).toHaveCSS("animation-play-state", "paused");
  });
});

test("keyboard focus shows the cyan focus ring (WCAG 2.4.7)", async ({ page }) => {
  await page.goto("/");
  const cta = page.getByRole("link", { name: /Escríbenos por WhatsApp/ });
  await cta.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");

  await expect(cta).toBeFocused();
  await expect(cta).toHaveCSS("outline-style", "solid");
  await expect(cta).toHaveCSS("outline-color", "rgb(0, 229, 255)");
  await expect(cta).toHaveCSS("outline-width", "2px");
});

test("publishes SportsActivityLocation JSON-LD", async ({ page }) => {
  await page.goto("/");
  const raw = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  const data = JSON.parse(raw ?? "{}");

  expect(data).toMatchObject({
    "@type": "SportsActivityLocation",
    name: "Latin Pro",
    telephone: "+573232940600",
    address: {
      addressLocality: "Fusagasugá",
      addressRegion: "Cundinamarca",
      addressCountry: "CO",
    },
  });
});

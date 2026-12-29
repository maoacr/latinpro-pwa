import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const WCAG_22_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];
const WHATSAPP = "https://wa.me/573232940600";
const SHORT_SUBTITLE = "Entra con el usuario que te dio la academia.";
const LONG_SUBTITLE =
  "Entra con el usuario que te dio la academia para revisar tu plan, tus pagos y tus torneos.";

const viewports = [
  { name: "móvil", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "escritorio", width: 1440, height: 900 },
] as const;

for (const viewport of viewports) {
  test.describe(`login at ${viewport.width}x${viewport.height} (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test.beforeEach(async ({ page }) => {
      await page.goto("/login");
    });

    test("renders the design copy", async ({ page }) => {
      await expect(
        page.getByRole("heading", { level: 1, name: "Bienvenida de vuelta" }),
      ).toBeVisible();

      if (viewport.name === "escritorio") {
        await expect(page.getByText(LONG_SUBTITLE)).toBeVisible();
        await expect(page.getByText(SHORT_SUBTITLE)).toBeHidden();
      } else {
        await expect(page.getByText(SHORT_SUBTITLE)).toBeVisible();
        await expect(page.getByText(LONG_SUBTITLE)).toBeHidden();
      }

      if (viewport.name === "móvil") {
        await expect(page.getByText("Iniciar sesión")).toBeVisible();
      } else {
        await expect(page.getByText("Iniciar sesión")).toBeHidden();
      }

      await expect(page.getByLabel("Usuario", { exact: true })).toBeVisible();
      await expect(page.getByLabel("Usuario", { exact: true })).toHaveAttribute("placeholder", "Tu usuario");
      await expect(page.getByLabel("Contraseña", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Ingresar" })).toBeVisible();
      await expect(page.getByText("¿Aún no tienes acceso?")).toBeVisible();
      await expect(page.getByText(/correo/i)).toHaveCount(0);
    });

    test("links go to the landing and the academy WhatsApp", async ({ page }) => {
      const back = page.getByRole("link", { name: "Volver al inicio" });
      await expect(back).toHaveCount(1);
      await expect(back).toBeVisible();
      await expect(back).toHaveAttribute("href", "/");
      await expect(back).toHaveText(viewport.name === "móvil" ? "←" : "Volver al inicio");

      await expect(
        page.getByRole("link", { name: /¿Olvidaste tu contraseña\?/ }),
      ).toHaveAttribute("href", WHATSAPP);
      await expect(
        page.getByRole("link", { name: /Escríbenos por WhatsApp/ }),
      ).toHaveAttribute("href", WHATSAPP);
    });

    test("shows inline errors when submitted empty", async ({ page }) => {
      await page.getByRole("button", { name: "Ingresar" }).click();

      const username = page.getByLabel("Usuario", { exact: true });
      const password = page.getByLabel("Contraseña", { exact: true });
      await expect(page.getByText("Escribe tu usuario.")).toBeVisible();
      await expect(page.getByText("Escribe tu contraseña.")).toBeVisible();
      await expect(username).toHaveAttribute("aria-invalid", "true");
      await expect(password).toHaveAttribute("aria-invalid", "true");
      await expect(username).toBeFocused();
      await expect(page).toHaveURL(/\/login$/);
    });

    test("the 'Ver' toggle shows and hides the password", async ({ page }) => {
      const password = page.getByLabel("Contraseña", { exact: true });
      const toggle = page.getByRole("button", { name: "Ver contraseña" });
      await password.fill("1234567890");

      await expect(toggle).toHaveAttribute("aria-pressed", "false");
      await toggle.click();
      await expect(password).toHaveAttribute("type", "text");
      await expect(toggle).toHaveAttribute("aria-pressed", "true");
      await toggle.click();
      await expect(password).toHaveAttribute("type", "password");
    });

    // CI runs the @no-supabase tests on their own, against a build without Supabase.
    test("shows the unavailable alert when Supabase is not configured", { tag: "@no-supabase" }, async ({ page }) => {
      // Only when the app has no Supabase: with the variable blanked (otherwise Next.js
      // may load it from .env.local). With a local Supabase the real outcomes are
      // covered by e2e/auth.spec.ts.
      test.skip(
        process.env.NEXT_PUBLIC_SUPABASE_URL !== "",
        "Needs an app without Supabase: build and run with NEXT_PUBLIC_SUPABASE_URL= (blank)",
      );
      await page.getByLabel("Usuario", { exact: true }).fill("mariagomezp");
      await page.getByLabel("Contraseña", { exact: true }).fill("1234567890");
      await page.getByRole("button", { name: "Ingresar" }).click();

      // Scoped to the form: Next.js also renders an empty route announcer with role=alert.
      const alert = page.locator("form").getByRole("alert");
      await expect(alert).toHaveText(
        "No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.",
      );
      await expect(alert).toBeFocused();
      await expect(page).toHaveURL(/\/login$/);

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_22_AA_TAGS)
        .analyze();
      expect(results.violations).toEqual([]);
    });

    test("has no WCAG 2.2 AA axe violations", async ({ page }) => {
      const results = await new AxeBuilder({ page })
        .withTags(WCAG_22_AA_TAGS)
        .analyze();
      expect(results.violations).toEqual([]);
    });

    test("has no WCAG 2.2 AA axe violations with errors shown", async ({ page }) => {
      await page.getByRole("button", { name: "Ingresar" }).click();
      await expect(page.getByText("Escribe tu usuario.")).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(WCAG_22_AA_TAGS)
        .analyze();
      expect(results.violations).toEqual([]);
    });

    test("is not indexable", async ({ page }) => {
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        /noindex/,
      );
    });
  });
}

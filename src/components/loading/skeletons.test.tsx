// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

/*
 * Every private screen answers the tap with the shape of what is coming (log L106). This looks at
 * the code; e2e/skeletons.spec.ts compares each skeleton with its screen once it has its data.
 */

const files = (root: string) =>
  readdirSync(root, { recursive: true, encoding: "utf8" }).map((file) => `${root}/${file.replaceAll("\\", "/")}`);
const read = (file: string) => readFileSync(file, "utf8");

const PAGES = ["admin", "entrenador", "deportista"]
  .flatMap((area) => files(`src/app/${area}`))
  .filter((file) => file.endsWith("/page.tsx"));

/** The view of a page is sometimes a component the three roles share: then it has the skeleton. */
const SHARED_VIEWS: Record<string, string> = { NoticesPage: "src/components/notices/notices-page.tsx" };
/** Pages that read nothing, like an empty form: there is nothing to wait for. */
const WITHOUT_DATA = new Set(["mas", "configuracion/cuentas/nueva", "entrenadores/nuevo"].map((path) => `src/app/admin/${path}/page.tsx`));

describe("skeletons", () => {
  it("looks at every private page", () => expect(PAGES.length).toBeGreaterThan(75));

  it.each(PAGES.filter((page) => !WITHOUT_DATA.has(page)))("%s shows one while its data arrives", (page) => {
    const shared = Object.entries(SHARED_VIEWS).find(([view]) => read(page).includes(`<${view} `));
    const code = read(shared ? shared[1] : page);
    expect(code).toMatch(/<Suspense fallback=\{<\w+Loading\b/);
    expect(code).not.toMatch(/export const instant = false/);
  });

  it("each one is used, next to its page or in the shared ones", () => {
    const all = [...files("src/app"), ...files("src/components")].filter((file) => file.endsWith(".tsx"));
    const code = all.filter((file) => !file.endsWith(".test.tsx")).map(read).join("\n");
    const names = all
      .filter((file) => file.endsWith("/skeleton.tsx") || file === "src/components/loading/screens.tsx")
      .flatMap((file) => [...read(file).matchAll(/export function (\w+)/g)].map(([, name]) => name));
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((name) => !code.includes(`<${name}`))).toEqual([]);
  });
});

describe("links of the private areas", () => {
  /** Public pages, where there is no shell to show that something is on its way. */
  const PUBLIC = /^src\/(app\/(page|layout|login|sesion-expirada|sin-conexion|bienvenida|not-found|error)|components\/(site-|landing|auth|onboarding))/;
  it("answer the tap: AppLink, not next/link", () => {
    const plain = [...files("src/app"), ...files("src/components")]
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx") && !PUBLIC.test(file))
      .filter((file) => /import Link[^;]* from "next\/link"/.test(read(file)));
    expect(plain).toEqual(["src/components/navigation/app-link.tsx"]);
  });
});

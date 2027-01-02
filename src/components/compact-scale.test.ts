import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

/*
 * The compact scale (docs ADR-0042): each measure has one name in globals.css, and the screens, their
 * skeletons and the forms use that name. A measure written by hand in one of them is how the same row
 * ended up with two sizes. When something needs another measure, give it a name there.
 */

const SRC = join(process.cwd(), "src");

/** The public side keeps the measures of its own design, and `ui` the ones of its components. */
const PUBLIC = [
  /^components\/(landing|auth|ui)\//,
  /^components\/site-/,
  /^app\/(page|layout|login\/page|sesion-expirada\/page|sin-conexion\/page)\.tsx$/,
];

const BY_HAND: ReadonlyArray<[RegExp, string]> = [
  [/^text-(sm|base|lg|xl|[2-9]xl|\[(0\.[789]|1)[\d.]*rem\])$/, "type-meta, type-body, type-title, type-figure or type-page"],
  [/^text-xs$/, "type-tag"],
  [/^leading-(\[normal\]|\[1\.[2-6]\d?\]|relaxed|snug|tight)$/, "the line height of type-*, or leading-normal in a paragraph"],
  [/^rounded(-[trbl])?-(xl|[23]xl|lg|\[[\d.]+rem\])$/, "rounded-card or rounded-inner"],
  [/^(min-)?h-1[3-6]$/, "h-control or min-h-control"],
  [/^p-[5-9]$/, "p-card or p-page"],
  [/^py-[4-5]$/, "py-row"],
  [/^gap-([67]|1\d)$/, "gap-section or gap-stack"],
];

/** What has its own reason, with it. */
const ALLOWED: ReadonlyArray<[RegExp, string, string]> = [
  [/shell-nav\.tsx$/, "h-16", "the bottom bar of a phone"],
];

const isDialog = (names: readonly string[]) => names.includes("fixed");

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path] : [];
  });
}

const screens = [join(SRC, "app"), join(SRC, "components")]
  .flatMap(files)
  .map((path) => ({ name: relative(SRC, path), source: readFileSync(path, "utf8") }))
  .filter(({ name }) => !PUBLIC.some((skip) => skip.test(name)));

/** The strings of a file that hold classes, each one as its list of names. */
const classLists = (source: string) =>
  [...source.matchAll(/"([^"\n]+)"/g)].map(([, text]) => text.split(/\s+/).filter(Boolean));

const withoutVariant = (name: string) => name.replace(/^([a-z0-9@<>=[\]().-]+:)+/, "");

describe("compact scale (ADR-0042)", () => {
  it("finds the screens", () => {
    expect(screens.length).toBeGreaterThan(200);
  });

  it("no screen writes its measures by hand", () => {
    const found = screens.flatMap(({ name, source }) =>
      classLists(source).flatMap((names) =>
        names.flatMap((className) => {
          const measure = withoutVariant(className);
          const rule = BY_HAND.find(([pattern]) => pattern.test(measure));
          if (!rule || (isDialog(names) && /^p-/.test(measure))) return [];
          if (ALLOWED.some(([file, allowed]) => file.test(name) && allowed === measure)) return [];
          return [`${name}: ${className} → ${rule[1]}`];
        }),
      ),
    );
    expect(found).toEqual([]);
  });

  it("no element has two text sizes: which one wins would depend on the order of the styles", () => {
    const found = screens.flatMap(({ name, source }) =>
      classLists(source)
        .filter((names) => names.filter((className) => /^type-/.test(className)).length > 1)
        .map((names) => `${name}: ${names.join(" ")}`),
    );
    expect(found).toEqual([]);
  });

  it("on a phone the text of a field is never under 16 px, or an iPhone zooms in", () => {
    const styles = readFileSync(join(SRC, "app/globals.css"), "utf8");
    const sizes = [...styles.matchAll(/(@media[^{]*\{\s*)?:root \{([^}]*)\}/g)]
      .filter(([, media = ""]) => !media.includes("pointer: fine"))
      .flatMap(([, , body]) => [...body.matchAll(/--type-field: ([\d.]+)rem/g)].map(([, size]) => Number(size)));
    expect(sizes).toEqual([1]);
  });
});

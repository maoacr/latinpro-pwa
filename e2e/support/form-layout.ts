import { type Page, expect } from "@playwright/test";

/*
 * What the eye checks in a form: the controls of one line start at the same height, have the
 * same size and stay inside their grid. Only a real browser can measure it (subgrid, container
 * queries and the native date and select controls).
 */

type Box = { name: string; top: number; height: number; left: number; right: number };

export async function expectAlignedFields(page: Page) {
  const grids = await page.locator('[data-slot="field-grid"]:visible').evaluateAll((elements) =>
    elements.map((grid) => {
      const { left, right } = grid.getBoundingClientRect();
      const fields = [...grid.children].flatMap((field) => {
        const control = field.querySelector("input:not([type=checkbox]):not([aria-hidden]), select, textarea");
        if (!control) return [];
        const box = control.getBoundingClientRect();
        const label = field.querySelector("label");
        const tag = label?.nextElementSibling;
        return {
          line: Math.round(field.getBoundingClientRect().top),
          name: label?.textContent ?? "",
          tagFits: !label || !tag || tag.getBoundingClientRect().right <= field.getBoundingClientRect().right + 1,
          top: box.top,
          height: box.height,
          left: box.left,
          right: box.right,
        };
      });
      return { left, right, fields };
    }),
  );
  expect(grids.length, "the page has a form grid").toBeGreaterThan(0);

  const problems: string[] = [];
  for (const grid of grids) {
    const lines = new Map<number, Box>();
    for (const field of grid.fields) {
      const first = lines.get(field.line) ?? field;
      lines.set(field.line, first);
      if (Math.abs(field.top - first.top) > 1) problems.push(`"${field.name}" is not level with "${first.name}"`);
      if (Math.abs(field.height - first.height) > 1) problems.push(`"${field.name}" is not as tall as "${first.name}"`);
      if (!field.tagFits) problems.push(`the tag of "${field.name}" leaves its field`);
      if (field.left < grid.left - 1 || field.right > grid.right + 1) problems.push(`"${field.name}" leaves the form`);
    }
  }
  expect(problems).toEqual([]);
}

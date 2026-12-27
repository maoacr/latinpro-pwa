import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  resolve(process.cwd(), "src/app/globals.css"),
  "utf8",
);

/** Tokens of ADR-0031 (dark theme only, with the WCAG adjustments). */
const tokens: Record<string, string> = {
  background: "#05070D",
  foreground: "#F4F8FF",
  card: "#0A0F1E",
  "card-foreground": "#F4F8FF",
  secondary: "#0A1F6B",
  "secondary-foreground": "#F4F8FF",
  primary: "#0066FF",
  "primary-foreground": "#FFFFFF",
  accent: "#00E5FF",
  "accent-foreground": "#05070D",
  ring: "#00E5FF",
  award: "#D9A441",
  "award-foreground": "#05070D",
  muted: "#1B2A4A",
  "muted-foreground": "#9FB0CC",
  border: "#1B2A4A",
  input: "#4A6494",
  destructive: "#C42B3B",
  "destructive-foreground": "#FFFFFF",
  "primary-text": "#4D94FF",
  "destructive-text": "#FF6B7A",
};

function rootBlock(): string {
  const match = css.match(/:root\s*{([^}]*)}/);
  expect(match, ":root block").not.toBeNull();
  return match![1];
}

describe("design tokens (ADR-0031)", () => {
  it.each(Object.entries(tokens))(
    "defines --%s as %s in :root and exposes it as a Tailwind color",
    (name, value) => {
      expect(rootBlock()).toMatch(
        new RegExp(`--${name}:\\s*${value};`, "i"),
      );
      expect(css).toContain(`--color-${name}: var(--${name});`);
    },
  );

  it("uses a 1rem radius", () => {
    expect(rootBlock()).toMatch(/--radius:\s*1rem;/);
  });

  it("is dark theme only: no light/dark override block", () => {
    expect(css).not.toMatch(/\.dark\s*{/);
    expect(css).toMatch(/color-scheme:\s*dark/);
  });

  it("maps Archivo Black as display font and Inter as sans font", () => {
    expect(css).toMatch(/--font-display:\s*var\(--font-archivo-black\)/);
    expect(css).toMatch(/--font-sans:\s*var\(--font-inter\)/);
  });

  it("sets a 16px base with 1.6 line height", () => {
    expect(css).toMatch(/font-size:\s*16px/);
    expect(css).toMatch(/line-height:\s*1\.6/);
  });
});

import { describe, expect, it } from "vitest";

import { PACKAGE_MESSAGES } from "./packages-schema";
import {
  type BundleValues,
  PRICE_MESSAGES,
  type PersonalizedPrices,
  bundleMeta,
  nextChargeDay,
  parseBundle,
  parseUnitPrice,
  priceEffects,
  sameEffects,
} from "./personalized-prices";

const prices: PersonalizedPrices = {
  unitPriceCop: 45000,
  bundles: [
    { id: "b4", quantity: 4, priceCop: 160000, active: true },
    { id: "b6", quantity: 6, priceCop: 300000, active: false },
    { id: "b8", quantity: 8, priceCop: 300000, active: true },
  ],
};

const values = (overrides: Partial<BundleValues> = {}): BundleValues => ({
  quantity: "5",
  priceCop: "200000",
  active: true,
  ...overrides,
});

describe("parseBundle (ADR-0009, L93)", () => {
  it("reads the quantity and the price of all the classes together", () => {
    expect(parseBundle(values({ quantity: " 5 " }), prices, null)).toEqual({
      ok: true,
      value: { quantity: 5, priceCop: 200000, active: true },
    });
  });

  it.each([
    ["no quantity", { quantity: "" }, { quantity: PRICE_MESSAGES.quantityRequired }],
    ["a single class", { quantity: "1" }, { quantity: PRICE_MESSAGES.quantityRange }],
    ["more than the athlete can choose", { quantity: "100" }, { quantity: PRICE_MESSAGES.quantityRange }],
    ["half a class", { quantity: "4.5" }, { quantity: PRICE_MESSAGES.quantityRange }],
    ["no price", { priceCop: " " }, { priceCop: PACKAGE_MESSAGES.priceRequired }],
    ["a price with dots", { priceCop: "200.000" }, { priceCop: PACKAGE_MESSAGES.priceInteger }],
    ["a price of zero", { priceCop: "0" }, { priceCop: PACKAGE_MESSAGES.pricePositive }],
    ["the price of the loose classes", { priceCop: "225000" }, { priceCop: "Debe ser menos de $225.000, lo que valen 5 clases sueltas." }],
    ["a quantity that exists", { quantity: "4" }, { quantity: "Ya existe un paquete de 4 clases personalizadas." }],
    [
      "a quantity that exists, inactive",
      { quantity: "6" },
      { quantity: "Ya existe un paquete de 6 clases personalizadas. Está inactivo: edítalo para volver a ofrecerlo." },
    ],
  ])("refuses %s", (_case, overrides, errors) => {
    expect(parseBundle(values(overrides), prices, null)).toEqual({ ok: false, errors });
  });

  it("says every wrong field at once", () => {
    expect(parseBundle(values({ quantity: "", priceCop: "" }), prices, null)).toEqual({
      ok: false,
      errors: { quantity: PRICE_MESSAGES.quantityRequired, priceCop: PACKAGE_MESSAGES.priceRequired },
    });
  });

  it("keeps its own quantity when it is edited, and an inactive one needs no saving", () => {
    expect(parseBundle(values({ quantity: "4", priceCop: "150000" }), prices, "b4").ok).toBe(true);
    expect(parseBundle(values({ quantity: "6", priceCop: "300000", active: false }), prices, "b6").ok).toBe(true);
    expect(parseBundle(values({ quantity: "6", priceCop: "300000" }), prices, "b6").ok).toBe(false);
  });
});

describe("parseUnitPrice (ADR-0009, L93)", () => {
  it("accepts whole pesos while every active bundle still saves", () => {
    expect(parseUnitPrice("50000", prices)).toEqual({ ok: true, value: 50000 });
    expect(parseUnitPrice("40001", prices)).toEqual({ ok: true, value: 40001 });
  });

  it("names the bundles that would save nothing", () => {
    expect(parseUnitPrice("40000", prices)).toEqual({
      ok: false,
      errors: "Con ese precio, el paquete de 4 clases no ahorra nada. Primero bájale el precio o desactívalo.",
    });
    expect(parseUnitPrice("30000", prices)).toEqual({
      ok: false,
      errors: "Con ese precio, los paquetes de 4 y 8 clases no ahorran nada. Primero bájales el precio o desactívalos.",
    });
  });

  it("refuses an empty price, dots and a typo with extra zeros", () => {
    expect(parseUnitPrice("", prices)).toEqual({ ok: false, errors: PACKAGE_MESSAGES.priceRequired });
    expect(parseUnitPrice("45.000", prices)).toEqual({ ok: false, errors: PACKAGE_MESSAGES.priceInteger });
    expect(parseUnitPrice("4500000", prices)).toEqual({ ok: false, errors: "El precio puede ser de hasta $1.000.000." });
  });
});

describe("priceEffects: who pays another price", () => {
  const counts = [
    { quantity: 2, athletes: 3 },
    { quantity: 4, athletes: 1 },
  ];

  it("a new unit price reaches only the quantities without a bundle", () => {
    expect(priceEffects(counts, prices, { ...prices, unitPriceCop: 50000 })).toEqual([
      { quantity: 2, athletes: 3, fromCop: 90000, toCop: 100000 },
    ]);
  });

  it("an athlete whose bundle is taken away pays her classes one by one", () => {
    const bundles = prices.bundles.map((bundle) => ({ ...bundle, active: false }));
    expect(priceEffects(counts, prices, { ...prices, bundles })).toEqual([
      { quantity: 4, athletes: 1, fromCop: 160000, toCop: 180000 },
    ]);
  });

  it("a new bundle nobody chose reaches nobody", () => {
    const bundles = [...prices.bundles, { id: "", quantity: 3, priceCop: 120000, active: true }];
    expect(priceEffects(counts, prices, { ...prices, bundles })).toEqual([]);
  });

  it("tells whether what the admin saw is still true", () => {
    const seen = priceEffects(counts, prices, { ...prices, unitPriceCop: 50000 });
    expect(sameEffects(seen, structuredClone(seen))).toBe(true);
    expect(sameEffects(seen, [{ ...seen[0], athletes: 4 }])).toBe(false);
    expect(sameEffects(seen, [])).toBe(false);
  });
});

describe("texts", () => {
  it("says what each class costs and what the bundle saves", () => {
    expect(bundleMeta(45000, { quantity: 4, priceCop: 160000 })).toBe("$160.000 COP · $40.000 cada clase · Ahorra $20.000");
    expect(bundleMeta(45000, { quantity: 6, priceCop: 300000 })).toBe("$300.000 COP · $50.000 cada clase");
  });

  it("counts from the first day of next month, in Bogotá", () => {
    expect(nextChargeDay(new Date("2027-01-01T03:00:00Z"))).toBe("1 de enero");
    expect(nextChargeDay(new Date("2027-01-01T06:00:00Z"))).toBe("1 de febrero");
  });
});

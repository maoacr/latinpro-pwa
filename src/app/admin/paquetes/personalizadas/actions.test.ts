import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isAdmin: vi.fn(),
  prices: vi.fn(),
  counts: vi.fn(),
  saveUnitPrice: vi.fn(),
  saveBundle: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/athletes/create-athlete", () => ({ callerIsActiveAdmin: mocks.isAdmin }));
vi.mock("@/lib/catalog/personalized-prices-data", () => ({
  loadPersonalizedPrices: mocks.prices,
  loadQuantityCounts: mocks.counts,
  saveUnitPrice: mocks.saveUnitPrice,
  saveBundle: mocks.saveBundle,
}));

import { PRICE_MESSAGES } from "@/lib/catalog/personalized-prices";

import { saveBundleAction, saveUnitPriceAction } from "./actions";

const B4 = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
const off = { quantity: "4", priceCop: "160000", active: false };
const effect = { quantity: 4, athletes: 2, fromCop: 160000, toCop: 180000 };

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.isAdmin.mockResolvedValue(true);
  mocks.prices.mockResolvedValue({
    unitPriceCop: 45000,
    bundles: [{ id: B4, quantity: 4, priceCop: 160000, active: true }],
  });
  mocks.counts.mockResolvedValue([{ quantity: 4, athletes: 2 }]);
  mocks.saveUnitPrice.mockResolvedValue("saved");
  mocks.saveBundle.mockResolvedValue("saved");
});

describe("personalized price actions (ADR-0009, L93)", () => {
  it("saves at once a price that reaches nobody", async () => {
    expect(await saveUnitPriceAction("50000", null)).toEqual({ status: "saved" });
    expect(mocks.saveUnitPrice).toHaveBeenCalledWith({}, 50000);
    expect(mocks.revalidatePath).toHaveBeenCalled();
  });

  it("asks before taking away a bundle somebody has, and saves it with what was seen", async () => {
    expect(await saveBundleAction(B4, off, null)).toEqual({ status: "confirm", effects: [effect] });
    expect(mocks.saveBundle).not.toHaveBeenCalled();
    expect(await saveBundleAction(B4, off, [effect])).toEqual({ status: "saved" });
    expect(mocks.saveBundle).toHaveBeenCalledWith({}, B4, { quantity: 4, priceCop: 160000, active: false });
  });

  it("asks again when it now reaches somebody else", async () => {
    expect(await saveBundleAction(B4, off, [{ ...effect, athletes: 1 }])).toEqual({
      status: "confirm",
      effects: [effect],
    });
    expect(mocks.saveBundle).not.toHaveBeenCalled();
  });

  it("checks the values again on the server", async () => {
    expect(await saveUnitPriceAction("40000", null)).toMatchObject({ status: "invalid" });
    expect(await saveBundleAction(null, { ...off, active: true }, null)).toMatchObject({
      status: "invalid",
      errors: { quantity: expect.stringContaining("Ya existe") },
    });
    expect(await saveUnitPriceAction(45000 as never, null)).toEqual({ status: "error" });
    expect(await saveUnitPriceAction("50000", "yes" as never)).toEqual({ status: "error" });
    expect(await saveBundleAction("x", off, null)).toEqual({ status: "error" });
    expect(mocks.saveUnitPrice).not.toHaveBeenCalled();
    expect(mocks.saveBundle).not.toHaveBeenCalled();
  });

  it("writes nothing for somebody who is not an active admin", async () => {
    mocks.isAdmin.mockResolvedValue(false);
    expect(await saveUnitPriceAction("50000", null)).toEqual({ status: "error" });
    expect(mocks.prices).not.toHaveBeenCalled();
  });

  it("explains what the database refused because another admin was faster", async () => {
    mocks.saveBundle.mockResolvedValueOnce("conflict").mockResolvedValueOnce("duplicate");
    const fresh = { quantity: "5", priceCop: "200000", active: true };
    expect(await saveBundleAction(null, fresh, null)).toEqual({ status: "error", message: PRICE_MESSAGES.notCheaper });
    expect(await saveBundleAction(null, fresh, null)).toEqual({
      status: "invalid",
      errors: { quantity: "Ya existe un paquete de 5 clases personalizadas." },
    });
  });

  it("does not create again a bundle that no longer exists", async () => {
    expect(await saveBundleAction("6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f99", off, null)).toEqual({
      status: "error",
      message: PRICE_MESSAGES.notFound,
    });
  });
});

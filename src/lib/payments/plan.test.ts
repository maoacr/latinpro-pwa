import { describe, expect, it } from "vitest";

import { planInForce } from "./plan";

const sel = (id: string, effectiveMonth: string) => ({ id, effectiveMonth });

describe("plan in force (latest selection effective on or before the month)", () => {
  const selections = [sel("jan", "2030-01-01"), sel("mar", "2030-03-01")];

  it("has no plan before the first selection", () => {
    expect(planInForce(selections, "2029-12-01")).toBeNull();
  });

  it("carries a selection over until it is changed", () => {
    expect(planInForce(selections, "2030-02-01")?.id).toBe("jan");
    expect(planInForce(selections, "2030-03-01")?.id).toBe("mar");
    expect(planInForce(selections, "2031-07-01")?.id).toBe("mar");
  });

  it("accepts any day of the month", () => {
    expect(planInForce(selections, "2030-03-20")?.id).toBe("mar");
  });
});

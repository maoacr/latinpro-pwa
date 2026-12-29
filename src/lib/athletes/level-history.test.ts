import { describe, expect, it } from "vitest";

import {
  bogotaToday,
  currentEntry,
  formatEffectiveDate,
  isScheduled,
  newestFirst,
  registrationDate,
} from "./level-history";

const entry = (id: string, effectiveFrom: string, createdAt = "2026-01-01T00:00:00Z") => ({
  id,
  effectiveFrom,
  createdAt,
});

describe("level history (S10: current = latest entry effective on or before today)", () => {
  it("uses the America/Bogota date", () => {
    // 03:00 UTC on Jan 2 is still Jan 1 in Bogotá (UTC-5).
    expect(bogotaToday(new Date("2026-01-02T03:00:00Z"))).toBe("2026-01-01");
    expect(bogotaToday(new Date("2026-01-02T05:00:00Z"))).toBe("2026-01-02");
  });

  it("picks the latest entry on or before today; a backdated entry becomes current", () => {
    const entries = [entry("initial", "2025-01-10"), entry("backdated", "2026-03-01")];
    expect(currentEntry(entries, "2026-06-01")?.id).toBe("backdated");
  });

  it("keeps the current entry while a future one is scheduled", () => {
    const entries = [entry("initial", "2025-01-10"), entry("scheduled", "2026-07-01")];
    expect(currentEntry(entries, "2026-06-01")?.id).toBe("initial");
    expect(isScheduled(entries[1], "2026-06-01")).toBe(true);
    expect(isScheduled(entries[0], "2026-06-01")).toBe(false);
  });

  it("an entry effective today is current, not scheduled", () => {
    const entries = [entry("initial", "2025-01-10"), entry("today", "2026-06-01")];
    expect(currentEntry(entries, "2026-06-01")?.id).toBe("today");
    expect(isScheduled(entries[1], "2026-06-01")).toBe(false);
  });

  it("breaks same-day ties by creation time and answers null without past entries", () => {
    const entries = [
      entry("first", "2026-01-01", "2026-01-01T10:00:00Z"),
      entry("second", "2026-01-01", "2026-01-01T11:00:00Z"),
    ];
    expect(currentEntry(entries, "2026-01-01")?.id).toBe("second");
    expect(currentEntry([entry("future", "2027-01-01")], "2026-01-01")).toBeNull();
  });

  it("orders the history newest first and formats the date in Spanish", () => {
    const entries = [entry("a", "2025-01-10"), entry("b", "2027-01-01"), entry("c", "2026-03-01")];
    expect(newestFirst(entries).map((item) => item.id)).toEqual(["b", "c", "a"]);
    expect(formatEffectiveDate("2020-01-15")).toBe("15 de enero de 2020");
  });
});

describe("registration date (S11: 'Aplica desde' is never earlier)", () => {
  it("is the America/Bogota day the profile was created", () => {
    expect(registrationDate("2026-01-01T03:00:00Z")).toBe("2025-12-31");
    expect(registrationDate("2026-01-01T05:00:00Z")).toBe("2026-01-01");
    expect(registrationDate("2026-01-01T05:00:00+00:00")).toBe("2026-01-01");
  });
});

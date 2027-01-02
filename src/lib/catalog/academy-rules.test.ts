import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { everyMonth } from "@/lib/payments/due-days";

import { RULE_OPTIONS, dueDayHint, dueDayRule, reminderStart, rulesChangeSchema } from "./academy-rules";
import { loadAcademySettings, saveAcademyRules } from "./academy-rules-data";

const DEC_31 = new Date("2027-01-01T04:30:00Z"); // 23:30 in Bogotá.
const january = { fromMonth: "2027-01-01", currentDay: 5 };

describe("rules the admin can choose", () => {
  it("accepts any of the values offered, alone or together", () => {
    expect(rulesChangeSchema.safeParse({}).success).toBe(true);
    for (const [rule, options] of Object.entries(RULE_OPTIONS)) {
      for (const { value } of options) expect(rulesChangeSchema.safeParse({ [rule]: value }).success).toBe(true);
    }
  });

  it.each([
    { dueDay: 2 },
    { dueDay: 16 },
    { coachDays: 0 },
    { coachDays: 31 },
    { noticeHours: 12 },
    { maxPerHour: 0 },
    { maxPerHour: 21 },
    { retentionMonths: 1 },
    { retentionMonths: "12" },
    { lockout_user_max: 100 },
  ])("refuses %j", (change) => {
    expect(rulesChangeSchema.safeParse(change).success).toBe(false);
  });
});

describe("last day to pay", () => {
  it("shows the day of next month, and until then the one of this month", () => {
    expect(dueDayRule(everyMonth(5), DEC_31)).toEqual({ dueDay: 5, change: january });
    const scheduled = [...everyMonth(5), { fromMonth: "2027-01-01", lastDay: 10 }];
    expect(dueDayRule(scheduled, DEC_31)).toEqual({ dueDay: 10, change: january });
    expect(dueDayRule(scheduled, new Date("2027-01-01T05:00:00Z"))).toEqual({
      dueDay: 10,
      change: { fromMonth: "2027-02-01", currentDay: 10 },
    });
  });

  it("says from when", () => {
    expect(dueDayHint(5, january)).toBe(
      "Si lo cambias, empieza el 1 de enero. Quien entra hasta ese día paga el mes completo.",
    );
    expect(dueDayHint(10, january)).toBe(
      "Empieza el 1 de enero; diciembre sigue con el día 5. Quien entra hasta ese día paga el mes completo.",
    );
    expect(reminderStart(5, january)).toBe("el día 6 de cada mes");
    expect(reminderStart(10, january)).toBe("el día 6 (desde enero, el día 11)");
  });
});

describe("academy settings in the database", () => {
  const client = (settings: Record<string, number>, answer: object = { data: "saved", error: null }) => {
    const rpc = vi.fn(async () => answer);
    const from = (table: string) => ({
      select: () =>
        table === "settings"
          ? {
              eq: (_: string, key: string) => ({
                maybeSingle: async () => ({ data: key in settings ? { value: settings[key] } : null, error: null }),
              }),
            }
          : Promise.resolve({ data: [{ from_month: "2027-01-01", last_day: 10 }], error: null }),
    });
    return { client: { from, rpc } as never, rpc };
  };

  it("reads each rule, or its default", async () => {
    expect(await loadAcademySettings(client({}).client, DEC_31)).toEqual({
      rules: { dueDay: 10, coachDays: 7, noticeHours: 24, maxPerHour: 3, retentionMonths: 12 },
      dueDayChange: january,
    });
    const stored = client({ attendance_coach_days: 3, personalized_notice_hours: 48, personalized_max_per_hour: 2, receipt_retention_months: 24 });
    expect((await loadAcademySettings(stored.client, DEC_31)).rules).toEqual({
      dueDay: 10,
      coachDays: 3,
      noticeHours: 48,
      maxPerHour: 2,
      retentionMonths: 24,
    });
  });

  it("sends only what changed, and the month only with the day", async () => {
    const { client: db, rpc } = client({});
    expect(await saveAcademyRules(db, { coachDays: 3 }, "2027-01-01")).toBe("saved");
    expect(rpc).toHaveBeenLastCalledWith("save_academy_rules", { p_coach_days: 3 });
    await saveAcademyRules(db, { maxPerHour: 4 }, "2027-01-01");
    expect(rpc).toHaveBeenLastCalledWith("save_academy_rules", { p_max_per_hour: 4 });
    await saveAcademyRules(db, { dueDay: 8 }, "2027-01-01");
    expect(rpc).toHaveBeenLastCalledWith("save_academy_rules", { p_due_day: 8, p_due_from: "2027-01-01" });
  });

  it.each([
    [{ data: "month_changed", error: null }, "month_changed"],
    [{ data: null, error: { code: "42501" } }, "forbidden"],
    [{ data: null, error: { code: "23514" } }, "error"],
  ])("answers %j as %s", async (answer, status) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await saveAcademyRules(client({}, answer).client, { coachDays: 3 }, "2027-01-01")).toBe(status);
  });
});

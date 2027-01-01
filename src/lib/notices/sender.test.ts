// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { type Deliver, type Delivery, sendWaitingNotices } from "./sender";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const device = (n: number) => ({ id: uuid(900 + n), endpoint: `https://fcm.googleapis.com/${n}`, p256dh: "key", auth: "auth" });
const NOW = new Date("2027-01-08T20:00:00Z"); // 15:00 in Bogotá.

const slots = [{ weekday: 1, startsAt: "16:00", endsAt: "18:00" }];
const reminder = (n: number, devices = [device(n)]) => ({
  id: uuid(n),
  kind: "class_reminder",
  data: { groupId: uuid(500), groupName: "Nivel 2", date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" },
  role: "athlete",
  devices,
});

describe("sendWaitingNotices", () => {
  let batches: unknown[][];
  let settled: { p_results: { id: string; outcome: string }[]; p_gone: string[] }[];
  let deliver: ReturnType<typeof vi.fn<Deliver>>;
  const admin = {
    rpc: vi.fn(async (name: string, args: never) => {
      if (name === "claim_notices") return { data: batches.shift() ?? [], error: null };
      settled.push(args);
      return { data: null, error: null };
    }),
  };
  const send = (clock = () => NOW) => sendWaitingNotices(admin as never, deliver, clock);

  beforeEach(() => {
    settled = [];
    batches = [];
    deliver = vi.fn<Deliver>(async () => "sent");
  });

  it("sends each notice to every device of the person and settles it", async () => {
    batches = [[reminder(1, [device(1), device(2)])]];
    expect(await send()).toEqual({ sent: 1, no_device: 0, failed: 0, retry: 0 });
    expect(deliver.mock.calls.map(([to]) => to.id)).toEqual([device(1).id, device(2).id]);
    expect(deliver.mock.calls[0][1]).toEqual({
      id: uuid(1),
      title: "Tienes clase hoy a las 16:00",
      body: "Nivel 2",
      url: "/deportista/notificaciones",
    });
    expect(settled).toEqual([{ p_results: [{ id: uuid(1), outcome: "sent" }], p_gone: [] }]);
  });

  it("lets a reminder live until the class starts, and the rest a day", async () => {
    batches = [
      [
        reminder(1),
        { ...reminder(2), kind: "payment_confirmed", data: { paymentId: uuid(3), period: "2027-01-01" } },
        { ...reminder(4), kind: "document_requested", data: { documents: [{ id: uuid(5), name: "Certificado médico" }] } },
        { ...reminder(6), kind: "group_timetable_changed", data: { groupId: uuid(500), groupName: "Nivel 2", slots, was: slots } },
        { ...reminder(7), kind: "plan_price_changed", data: { from: "2027-02-01", wasCop: 180000, totalCop: 190000 } },
      ],
    ];
    await send();
    expect(deliver.mock.calls.map(([, , options]) => options)).toEqual([
      { ttl: 3600, urgent: true },
      { ttl: 86400, urgent: false },
      { ttl: 86400, urgent: false },
      { ttl: 86400, urgent: true },
      { ttl: 86400, urgent: false },
    ]);
  });

  it.each<[string, Delivery[], string, number]>([
    ["one device got it", ["retry", "sent"], "sent", 0],
    ["the service is busy", ["retry", "failed"], "retry", 0],
    ["the service refuses it", ["failed"], "failed", 0],
    ["no device is left", ["gone", "gone"], "no_device", 2],
    ["one is gone and one got it", ["gone", "sent"], "sent", 1],
  ])("when %s", async (_, answers, outcome, gone) => {
    batches = [[reminder(1, answers.map((__, index) => device(index)))]];
    deliver.mockImplementation(async (to) => answers[Number(to.endpoint.slice(-1))]);
    await send();
    expect(settled[0].p_results).toEqual([{ id: uuid(1), outcome }]);
    expect(settled[0].p_gone).toHaveLength(gone);
  });

  it("does not let an unreadable notice stop the others", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    batches = [[{ ...reminder(1), data: { name: "Sofía" } }, reminder(2)]];
    expect(await send()).toMatchObject({ sent: 1, failed: 1 });
    expect(log.mock.calls.join()).not.toContain("Sofía");
    log.mockRestore();
  });

  it("goes on while there are full batches, and settles every ten", async () => {
    batches = [Array.from({ length: 50 }, (_, n) => reminder(n)), [reminder(60)]];
    expect(await send()).toMatchObject({ sent: 51 });
    expect(settled.map(({ p_results }) => p_results.length)).toEqual([10, 10, 10, 10, 10, 1]);
  });

  it("stops asking for more when its time is over", async () => {
    batches = Array.from({ length: 3 }, () => Array.from({ length: 50 }, (_, n) => reminder(n)));
    let now = NOW.getTime();
    deliver.mockImplementation(async () => {
      now += 1000;
      return "sent";
    });
    expect(await send(() => new Date(now))).toMatchObject({ sent: 50 });
  });

  it("fails without saying what it was sending when the database does", async () => {
    admin.rpc.mockResolvedValueOnce({ data: null, error: { code: "42501" } } as never);
    await expect(send()).rejects.toThrow("claim_notices: 42501");
  });
});

import { describe, expect, it } from "vitest";

import { type NoticeContent, type NoticeKind, agoLabel, noticeHref, noticeText, parseNotice, pushText } from "./notice";

const ID = "3f0e8c1a-1111-4222-8333-444455556666";
const TODAY = "2027-01-07";
const slot = { date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" };
const groupClass = { groupName: "Nivel 2", ...slot };
const closure = { reason: "Mateo está enfermo", makeup: true, hadMakeup: false, classes: [groupClass] };
const personalized = { classId: ID, coachName: "Laura Gómez", athleteName: "Sofía Ramírez", ...slot };
const payment = { paymentId: ID, period: "2027-01-01" };
const makeup = {
  groupName: "Nivel 2",
  date: "2027-01-08",
  startsAt: "16:00",
  reason: "Mateo está enfermo",
  makeup: true,
  makeupDate: "2027-01-15",
  makeupStartsAt: "10:00",
  makeupEndsAt: "12:00",
};

const notice = (kind: NoticeKind, data: object): NoticeContent => {
  const parsed = parseNotice({ kind, data });
  if (!parsed) throw new Error(`unreadable ${kind}`);
  return parsed;
};

/** One of each, as the triggers write them, with what a locked screen must not show. */
const EVERY: Record<NoticeKind, object> = {
  class_reminder: { groupId: ID, ...groupClass },
  class_cancelled: closure,
  class_restored: { ...closure, hadMakeup: true },
  makeup_changed: { changeId: ID, state: "2027-01-15T10:00", ...makeup },
  personalized_booked: personalized,
  personalized_moved: { ...personalized, wasDate: "2027-01-09", wasStartsAt: "09:00", coachChanged: false },
  personalized_cancelled: { ...personalized, reason: "Mateo está enfermo", byAthlete: false },
  payment_due: { periods: ["2027-01-01"] },
  payment_confirmed: payment,
  payment_rejected: { ...payment, reason: "El valor no es $180.000" },
  receipt_received: { ...payment, athleteName: "Sofía Ramírez" },
};
const KINDS = Object.keys(EVERY) as NoticeKind[];

describe("pushText", () => {
  it.each(KINDS)("%s: no name, group, reason or amount on the locked screen", (kind) => {
    const { title, body } = pushText(notice(kind, EVERY[kind]), TODAY);
    expect(title).not.toBe("");
    expect(body).not.toBe("");
    expect(`${title} ${body}`).not.toMatch(/Mateo|enfermo|Laura|Sofía|Nivel|\$|180/);
  });

  it.each([
    ["2027-01-08", "La clase de hoy a las 16:00 no se hará. Abre la app para ver el detalle."],
    ["2027-01-07", "La clase de mañana a las 16:00 no se hará. Abre la app para ver el detalle."],
    ["2027-01-04", "La clase del viernes 8 de enero a las 16:00 no se hará. Abre la app para ver el detalle."],
  ])("a class cancelled, read on %s", (today, body) => {
    expect(pushText(notice("class_cancelled", closure), today)).toEqual({ title: "Clase cancelada", body });
  });

  it("tells how many when the academy closes several days", () => {
    const classes = [groupClass, { ...groupClass, date: "2027-01-11" }, { ...groupClass, date: "2027-01-13" }];
    expect(pushText(notice("class_cancelled", { ...closure, classes }), TODAY).body).toBe(
      "Se cancelaron 3 clases. Abre la app para ver cuáles son.",
    );
  });

  it("tells when the class is", () => {
    expect(pushText(notice("class_reminder", EVERY.class_reminder), "2027-01-08").body).toBe("Tienes clase hoy a las 16:00.");
    expect(pushText(notice("personalized_moved", EVERY.personalized_moved), TODAY).body).toBe("Ahora es mañana a las 16:00.");
    expect(pushText(notice("makeup_changed", EVERY.makeup_changed), TODAY).body).toBe(
      "Tu clase se repone el viernes 15 de enero a las 10:00.",
    );
  });
});

describe("noticeText", () => {
  const text = (kind: NoticeKind, data: object, role: "athlete" | "coach" | "admin" = "athlete") =>
    noticeText(notice(kind, data), role);

  it("has the reason and the make-up of a cancelled class", () => {
    expect(text("class_cancelled", closure)).toEqual({
      title: "Clase cancelada",
      detail: "Nivel 2 · Viernes 8 de enero, 16:00 · Mateo está enfermo · Por reponer",
    });
    expect(text("class_cancelled", { ...closure, makeup: false }).detail).toMatch(/No se repone$/);
  });

  it("joins the classes of a closure of several days", () => {
    const classes = [groupClass, { ...groupClass, date: "2027-01-11" }, { ...groupClass, groupName: "Porras", date: "2027-01-12" }];
    expect(text("class_cancelled", { ...closure, reason: "Vacaciones", makeup: false, classes })).toEqual({
      title: "3 clases canceladas",
      detail: "Nivel 2, Porras · Viernes 8 de enero al martes 12 de enero · Vacaciones · No se repone",
    });
  });

  it("follows the make-up of a class", () => {
    expect(text("makeup_changed", makeup)).toEqual({
      title: "Reposición de clase",
      detail: "Nivel 2 · Viernes 15 de enero, 10:00 · Por la clase del viernes 8 de enero",
    });
    const noDate = { ...makeup, makeupDate: null, makeupStartsAt: null, makeupEndsAt: null };
    expect(text("makeup_changed", noDate).title).toBe("Reposición por programar");
    expect(text("makeup_changed", { ...noDate, makeup: false }).title).toBe("La clase no se repone");
  });

  it("names the other person of a personalized class", () => {
    expect(text("personalized_booked", personalized).detail).toBe("Con Laura Gómez · Viernes 8 de enero, 16:00");
    expect(text("personalized_booked", personalized, "coach").detail).toBe("Sofía Ramírez · Viernes 8 de enero, 16:00");
  });

  it("tells what changed of a personalized class", () => {
    expect(text("personalized_moved", EVERY.personalized_moved).detail).toMatch(/Antes: sábado 9 de enero, 09:00$/);
    const sameHour = { ...personalized, wasDate: slot.date, wasStartsAt: slot.startsAt, coachChanged: true };
    expect(text("personalized_moved", sameHour).title).toBe("Cambio de entrenador");
    expect(text("personalized_cancelled", { ...personalized, reason: null, byAthlete: true }, "coach").detail).toMatch(
      /La canceló la deportista$/,
    );
    expect(text("personalized_cancelled", { ...personalized, otherCoach: true }, "coach").detail).toMatch(/La da otro entrenador$/);
  });

  it("joins the payments she owes", () => {
    expect(text("payment_due", { periods: ["2026-12-01", "2027-01-01"] })).toEqual({
      title: "Tienes 2 pagos pendientes",
      detail: "De diciembre y enero. Paga y sube el comprobante.",
    });
  });
});

describe("noticeHref", () => {
  it.each([
    ["payment_rejected", "athlete", "/deportista/pagos/2027-01"],
    ["payment_due", "athlete", "/deportista/pagos/2027-01"],
    ["receipt_received", "admin", `/admin/pagos/${ID}`],
    ["class_cancelled", "athlete", "/deportista"],
    ["class_cancelled", "coach", "/entrenador"],
    ["class_reminder", "athlete", "/deportista/clases"],
    ["personalized_booked", "athlete", `/deportista/clases/personalizadas/${ID}`],
    ["personalized_booked", "coach", `/entrenador/agenda/personalizadas/${ID}`],
  ] as const)("%s for %s", (kind, role, href) => {
    expect(noticeHref(notice(kind, EVERY[kind]), role)).toBe(href);
  });

  it("does not send a coach to a class that is no longer hers", () => {
    expect(noticeHref(notice("personalized_cancelled", { ...personalized, otherCoach: true }), "coach")).toBe("/entrenador");
  });
});

describe("parseNotice", () => {
  it.each([
    ["an unknown kind", { kind: "tournament", data: {} }],
    ["facts of another kind", { kind: "class_reminder", data: payment }],
    ["no facts", { kind: "payment_due", data: null }],
  ])("answers null to %s", (_, row) => {
    expect(parseNotice(row)).toBeNull();
  });
});

describe("agoLabel", () => {
  it.each([
    ["2027-01-07T15:00:00Z", "ahora"],
    ["2027-01-07T14:50:00Z", "hace 10 min"],
    ["2027-01-07T13:00:00Z", "hace 2 h"],
    ["2027-01-06T14:00:00Z", "hace 1 día"],
    ["2027-01-04T14:00:00Z", "hace 3 días"],
    ["2026-12-30T14:00:00Z", "30 de diciembre"],
  ])("%s", (at, label) => {
    expect(agoLabel(at, new Date("2027-01-07T15:00:00Z"))).toBe(label);
  });
});

import { describe, expect, it } from "vitest";

import type { AppRole } from "@/lib/auth/roles";

import { type NoticeContent, type NoticeKind, agoLabel, isNews, noticeHref, noticeText, parseNotice, pushText } from "./notice";

const ID = "3f0e8c1a-1111-4222-8333-444455556666";
const TODAY = "2027-01-07";
const slot = { date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" };
const groupClass = { groupName: "Nivel 2", ...slot };
const closure = { reason: "Corte de luz o agua", makeup: true, hadMakeup: false, classes: [groupClass] };
const personalized = { classId: ID, coachName: "Laura Gómez", athleteName: "Sofía Ramírez", ...slot };
const payment = { paymentId: ID, period: "2027-01-01" };
const makeup = {
  groupName: "Nivel 2",
  date: "2027-01-08",
  startsAt: "16:00",
  reason: "Se fue la luz",
  makeup: true,
  makeupDate: "2027-01-15",
  makeupStartsAt: "10:00",
  makeupEndsAt: "12:00",
};

const requested = (...names: string[]) => ({ documents: names.map((name) => ({ id: ID, name })) });
const timetable = {
  groupId: ID,
  groupName: "Nivel 2",
  slots: [2, 4].map((weekday) => ({ weekday, startsAt: "15:30", endsAt: "17:30" })),
  was: [1, 3].map((weekday) => ({ weekday, startsAt: "16:00", endsAt: "18:00" })),
};
const newPrice = { from: "2027-02-01", wasCop: 180000, totalCop: 280000 };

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
  personalized_cancelled: { ...personalized, reason: "Tiene gripa", byAthlete: false },
  personalized_to_assign: { ...personalized, coachName: null, wasCoachName: "Laura Gómez", soon: true },
  personalized_coach: { ...personalized, wasCoachName: null },
  payment_due: { periods: ["2027-01-01"] },
  payment_confirmed: payment,
  payment_rejected: { ...payment, reason: "El valor no es $180.000" },
  receipt_received: { ...payment, athleteName: "Sofía Ramírez" },
  document_requested: requested("Permiso de Sofía"),
  group_timetable_changed: timetable,
  plan_price_changed: newPrice,
  main_guardian_requested: { changeId: ID },
};
const KINDS = Object.keys(EVERY) as NoticeKind[];

describe("pushText", () => {
  const push = (kind: NoticeKind, data: object, role: AppRole = "athlete", today = TODAY) =>
    pushText(notice(kind, data), role, today);

  it.each(KINDS.flatMap((kind) => (["athlete", "coach", "admin"] as const).map((role) => [kind, role] as const)))(
    "%s for %s: no athlete, amount or reason of her own on the locked screen",
    (kind, role) => {
      const { title, body } = push(kind, EVERY[kind], role);
      expect(title).not.toBe("");
      expect(body).not.toBe("");
      expect(`${title} ${body}`).not.toMatch(/Sofía|Ramírez|Tiene gripa|\$|180/);
    },
  );

  it("tells the class that is cancelled, why and whether it is made up", () => {
    expect(push("class_cancelled", closure)).toEqual({
      title: "Clase cancelada",
      body: "Nivel 2 · Viernes 8 de enero, 16:00 · Corte de luz o agua · Por reponer",
    });
  });

  it("starts with the dates when the academy closes several days", () => {
    const classes = [groupClass, { ...groupClass, groupName: "Porras", date: "2027-01-11" }];
    expect(push("class_cancelled", { ...closure, reason: "Festivo: Navidad", makeup: false, classes }, "coach")).toEqual({
      title: "2 clases canceladas",
      body: "Viernes 8 de enero al lunes 11 de enero · Nivel 2, Porras · Festivo: Navidad · No se reponen",
    });
  });

  it.each([
    ["2027-01-08", "Tienes clase hoy a las 16:00"],
    ["2027-01-07", "Tienes clase el viernes 8 de enero a las 16:00"],
  ])("a reminder sent on %s", (today, title) => {
    expect(push("class_reminder", EVERY.class_reminder, "athlete", today)).toEqual({ title, body: "Nivel 2" });
  });

  it("names the coach to the athlete, and nobody to the coach", () => {
    const { classId, coachName } = personalized;
    expect(push("class_reminder", { classId, coachName, ...slot }).body).toBe("Clase personalizada · con Laura Gómez");
    expect(push("personalized_booked", personalized).body).toBe("Con Laura Gómez · Viernes 8 de enero, 16:00");
    expect(push("personalized_booked", personalized, "coach").body).toBe("Viernes 8 de enero, 16:00");
  });

  it("shows a reason of the list, and says where one written by hand is", () => {
    const written = "Mateo está enfermo";
    expect(push("class_cancelled", { ...closure, reason: written }).body).toBe(
      "Nivel 2 · Viernes 8 de enero, 16:00 · El motivo está en la app · Por reponer",
    );
    expect(push("personalized_cancelled", { ...personalized, reason: "Clima" }).body).toMatch(/16:00 · Clima$/);
    expect(push("personalized_cancelled", EVERY.personalized_cancelled).body).toMatch(/16:00 · El motivo está en la app$/);
    expect(push("personalized_cancelled", { ...personalized, reason: null }).body).toMatch(/16:00$/);
    expect(push("payment_rejected", EVERY.payment_rejected).body).toBe("Pago de enero · El motivo está en la app");
    expect(push("payment_rejected", { ...payment, reason: null }).body).toBe("Pago de enero");
  });

  it("says how many documents are asked for, and not which, because their names are written by hand", () => {
    expect(push("document_requested", requested("Certificado médico"))).toEqual({
      title: "La academia te pide un documento",
      body: "Mira cuál es y súbelo en Mis documentos.",
    });
    expect(push("document_requested", requested("Hoja de vida", "Certificado de cursos"), "coach")).toEqual({
      title: "La academia te pide 2 documentos",
      body: "Mira cuáles son y súbelos en Mis documentos.",
    });
  });

  it.each(["athlete", "coach"] as const)("has the new timetable of the group and the one before, for the %s", (role) => {
    expect(push("group_timetable_changed", timetable, role)).toEqual({
      title: "Cambió el horario de tu grupo",
      body: "Nivel 2 · Martes y jueves de 15:30 a 17:30 · Antes: lunes y miércoles de 16:00 a 18:00",
    });
  });

  it("says from when her plan has another price, and the amounts only in the app", () => {
    expect(push("plan_price_changed", newPrice)).toEqual({
      title: "Cambia el valor de tu plan",
      body: "Desde el 1 de febrero. Mira cuánto pagas en Mi plan.",
    });
  });

  it("tells the month of a payment", () => {
    expect(push("payment_due", EVERY.payment_due)).toEqual({
      title: "Tienes un pago pendiente",
      body: "De enero. Paga y sube el comprobante.",
    });
    expect(push("receipt_received", EVERY.receipt_received, "admin").body).toBe("Pago de enero");
  });
});

describe("noticeText", () => {
  const text = (kind: NoticeKind, data: object, role: AppRole = "athlete") =>
    noticeText(notice(kind, data), role);

  it("has the reason and the make-up of a cancelled class", () => {
    expect(text("class_cancelled", closure)).toEqual({
      title: "Clase cancelada",
      detail: "Nivel 2 · Viernes 8 de enero, 16:00 · Corte de luz o agua · Por reponer",
    });
    expect(text("class_cancelled", { ...closure, makeup: false }).detail).toMatch(/No se repone$/);
  });

  it("joins the classes of a closure of several days", () => {
    const classes = [groupClass, { ...groupClass, date: "2027-01-11" }, { ...groupClass, groupName: "Porras", date: "2027-01-12" }];
    expect(text("class_cancelled", { ...closure, reason: "Vacaciones", makeup: false, classes })).toEqual({
      title: "3 clases canceladas",
      detail: "Viernes 8 de enero al martes 12 de enero · Nivel 2, Porras · Vacaciones · No se reponen",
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

  it("books one without a coach, and tells her who it is later (L109)", () => {
    expect(text("personalized_booked", { ...personalized, coachName: null }).detail).toBe("Entrenador por asignar · Viernes 8 de enero, 16:00");
    expect(text("personalized_coach", { ...personalized, wasCoachName: null })).toEqual({
      title: "Ya tienes entrenador",
      detail: "Con Laura Gómez · Viernes 8 de enero, 16:00",
    });
    expect(text("personalized_coach", { ...personalized, coachName: null, wasCoachName: "Ana Moreno" })).toEqual({
      title: "Cambio de entrenador",
      detail: "Entrenador por asignar · Viernes 8 de enero, 16:00 · Antes: Ana Moreno",
    });
  });

  it("asks the admin for a coach, and says why there is none (L109)", () => {
    const waiting = { ...personalized, coachName: null };
    expect(text("personalized_to_assign", waiting, "admin")).toEqual({
      title: "Falta asignar un entrenador",
      detail: "Sofía Ramírez · Viernes 8 de enero, 16:00",
    });
    const moved = { ...waiting, wasCoachName: "Laura Gómez", wasDate: "2027-01-09", wasStartsAt: "09:00", coachChanged: true };
    expect(text("personalized_to_assign", moved, "admin").detail).toBe(
      "Sofía Ramírez · Viernes 8 de enero, 16:00 · Antes: sábado 9 de enero, 09:00 · Ya no la da Laura Gómez",
    );
    expect(text("personalized_to_assign", { ...waiting, soon: true }, "admin").title).toBe("Una clase próxima sigue sin entrenador");
    expect(text("personalized_moved", EVERY.personalized_moved, "admin").detail).toMatch(/^Sofía Ramírez · Con Laura Gómez · /);
  });

  it("tells what changed of a personalized class", () => {
    expect(text("personalized_moved", EVERY.personalized_moved).detail).toMatch(/Antes: sábado 9 de enero, 09:00$/);
    const sameHour = { ...personalized, wasDate: slot.date, wasStartsAt: slot.startsAt, coachChanged: true };
    expect(text("personalized_moved", sameHour).title).toBe("Cambio de entrenador");
    expect(text("personalized_cancelled", { ...personalized, reason: null, byAthlete: true }, "coach").detail).toMatch(
      /La canceló la deportista$/,
    );
    expect(text("personalized_cancelled", { ...personalized, otherCoach: true }, "coach").detail).toMatch(/Ya no la das tú$/);
  });

  it("names the documents the academy asks for", () => {
    expect(text("document_requested", requested("Certificado médico", "Foto tipo carné"))).toEqual({
      title: "La academia te pide 2 documentos",
      detail: "Certificado médico · Foto tipo carné",
    });
  });

  it("has what her plan will cost and what it cost", () => {
    expect(text("plan_price_changed", newPrice)).toEqual({
      title: "Cambia el valor de tu plan",
      detail: "Desde el 1 de febrero: $280.000 COP al mes · Antes: $180.000 COP",
    });
  });

  it("says that another guardian has to accept, and not who (L102)", () => {
    const change = text("main_guardian_requested", EVERY.main_guardian_requested);
    expect(change.title).toBe("Cambio de acudiente principal");
    expect(change.detail).toMatch(/Falta que el nuevo acudiente acepte los términos/);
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
    ["personalized_moved", "admin", `/admin/personalizados/${ID}`],
    ["personalized_to_assign", "admin", `/admin/personalizados/${ID}`],
    ["personalized_coach", "athlete", `/deportista/clases/personalizadas/${ID}`],
    ["document_requested", "athlete", "/deportista/documentos"],
    ["document_requested", "coach", "/entrenador/documentos"],
    ["group_timetable_changed", "athlete", "/deportista/clases"],
    ["group_timetable_changed", "coach", "/entrenador/agenda"],
    ["plan_price_changed", "athlete", "/deportista/plan"],
    ["main_guardian_requested", "athlete", "/bienvenida/acudiente"],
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
    ["a day that is not one", { kind: "group_timetable_changed", data: { ...timetable, slots: [{ ...timetable.slots[0], weekday: 8 }] } }],
    ["a price without the one before", { kind: "plan_price_changed", data: { ...newPrice, wasCop: null } }],
  ])("answers null to %s", (_, row) => {
    expect(parseNotice(row)).toBeNull();
  });
});

describe("isNews", () => {
  // 10:00 in Bogotá.
  const now = new Date("2027-01-08T15:00:00Z");
  const payment: NoticeContent = {
    kind: "payment_confirmed",
    data: { paymentId: "3f0f1f2e-8a77-4c39-9f5a-0b8f4f2b7c11", period: "2027-01-01" },
  };
  const reminder = (startsAt: string): NoticeContent => ({
    kind: "class_reminder",
    data: {
      groupId: "3f0f1f2e-8a77-4c39-9f5a-0b8f4f2b7c11", groupName: "Nivel 2", date: "2027-01-08", startsAt, endsAt: "18:00",
    },
  });

  it("lasts a week", () => {
    expect(isNews(payment, "2027-01-01T15:00:00Z", now)).toBe(true);
    expect(isNews(payment, "2027-01-01T14:59:59Z", now)).toBe(false);
  });

  it("is not the reminder of a class that began", () => {
    expect(isNews(reminder("10:01"), "2027-01-08T14:00:00Z", now)).toBe(true);
    expect(isNews(reminder("10:00"), "2027-01-08T14:00:00Z", now)).toBe(false);
    const toAssign = (startsAt: string) => notice("personalized_to_assign", { ...personalized, coachName: null, startsAt });
    expect(isNews(toAssign("10:30"), "2027-01-08T14:00:00Z", now)).toBe(true);
    expect(isNews(toAssign("09:30"), "2027-01-08T14:00:00Z", now)).toBe(false);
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

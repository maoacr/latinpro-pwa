import { z } from "zod";

import { type AppRole, ROLE_HOME } from "@/lib/auth/roles";
import { bogotaDate, bogotaMoment, dayAndMonth, longDay } from "@/lib/attendance/dates";
import { OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import { AGENDA_PATH } from "@/lib/groups/schema";
import { isWeekday, timetableLabel } from "@/lib/groups/week";
import { isPredefinedReason } from "@/lib/hours/reasons";
import { ONBOARDING_GUARDIAN_PATH } from "@/lib/onboarding/paths";
import { personalizedLine, withCoach } from "@/lib/personalized/classes";
import { ADMIN_PERSONALIZED, ATHLETE_PERSONALIZED, coachClassPath } from "@/lib/personalized/paths";
import { formatCop, monthName } from "@/lib/plans/plan-choice";
import { MY_PLAN_PATH } from "@/lib/plans/paths";
import { MY_CLASSES_PATH } from "@/lib/schedule/paths";

/*
 * What a notice says (ADR-0039). The database stores the facts and this file puts them into
 * words: whole for the notification center, which only she opens, and almost whole for the
 * phone, whose locked screen anyone can read: there an athlete is never named, no amount is
 * shown, and what was written by hand (a reason out of the list, the name of a document) is only
 * said to be in the app.
 */

const date = z.iso.date();
const time = z.string().regex(/^\d{2}:\d{2}$/);
const slot = { date, startsAt: time, endsAt: time };

const groupClasses = z.object({
  reason: z.string(),
  makeup: z.boolean(),
  hadMakeup: z.boolean(),
  classes: z.array(z.object({ groupName: z.string(), ...slot })).min(1),
});
/** Null while the academy has not assigned anybody (L109). */
const coachName = z.string().nullable();
const personalized = z.object({ classId: z.uuid(), coachName, athleteName: z.string(), ...slot });
const payment = z.object({ paymentId: z.uuid(), period: date });
/** Weekly slots of a group. */
const timetable = z.array(z.object({ weekday: z.number().refine(isWeekday), startsAt: time, endsAt: time })).min(1);

const contentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("class_reminder"),
    data: z.union([
      z.object({ groupId: z.uuid(), groupName: z.string(), ...slot }),
      z.object({ classId: z.uuid(), coachName, ...slot }),
    ]),
  }),
  z.object({ kind: z.literal("class_cancelled"), data: groupClasses }),
  z.object({ kind: z.literal("class_restored"), data: groupClasses }),
  z.object({
    kind: z.literal("makeup_changed"),
    data: z.object({
      groupName: z.string(),
      date,
      startsAt: time,
      reason: z.string(),
      makeup: z.boolean(),
      makeupDate: date.nullable(),
      makeupStartsAt: time.nullable(),
      makeupEndsAt: time.nullable(),
    }),
  }),
  z.object({ kind: z.literal("personalized_booked"), data: personalized }),
  z.object({
    kind: z.literal("personalized_moved"),
    data: personalized.extend({ wasDate: date, wasStartsAt: time, coachChanged: z.boolean() }),
  }),
  z.object({
    kind: z.literal("personalized_cancelled"),
    data: personalized.extend({
      reason: z.string().nullish(),
      byAthlete: z.boolean().optional(),
      /** For who gave it: the class goes on without her. */
      otherCoach: z.literal(true).optional(),
    }),
  }),
  z.object({
    kind: z.literal("personalized_to_assign"),
    data: personalized.extend({
      /** It had a coach, who cannot give it any more. */
      wasCoachName: z.string().nullish(),
      /** It was moved, and its coach cannot at the new hour. */
      wasDate: date.optional(),
      wasStartsAt: time.optional(),
      /** It is less than a day away. */
      soon: z.literal(true).optional(),
    }),
  }),
  z.object({ kind: z.literal("personalized_coach"), data: personalized.extend({ wasCoachName: z.string().nullish() }) }),
  z.object({ kind: z.literal("payment_due"), data: z.object({ periods: z.array(date).min(1) }) }),
  z.object({ kind: z.literal("payment_confirmed"), data: payment }),
  z.object({ kind: z.literal("payment_rejected"), data: payment.extend({ reason: z.string().nullish() }) }),
  z.object({ kind: z.literal("receipt_received"), data: payment.extend({ athleteName: z.string() }) }),
  z.object({
    kind: z.literal("document_requested"),
    data: z.object({ documents: z.array(z.object({ id: z.uuid(), name: z.string() })).min(1) }),
  }),
  z.object({
    kind: z.literal("group_timetable_changed"),
    data: z.object({ groupId: z.uuid(), groupName: z.string(), slots: timetable, was: timetable }),
  }),
  z.object({ kind: z.literal("main_guardian_requested"), data: z.object({ changeId: z.uuid() }) }),
  z.object({
    kind: z.literal("plan_price_changed"),
    /** `from`: the first month with the new total. */
    data: z.object({ from: date, wasCop: z.number().int(), totalCop: z.number().int() }),
  }),
]);

export type NoticeContent = z.infer<typeof contentSchema>;
export type NoticeKind = NoticeContent["kind"];

export type NoticeText = { title: string; detail: string };
export type PushText = { title: string; body: string };

/** The facts of a notice, or null when they are not the ones of its kind. */
export function parseNotice(row: { kind: unknown; data: unknown }): NoticeContent | null {
  return contentSchema.safeParse({ kind: row.kind, data: row.data }).data ?? null;
}

/** After a week a notice is only in the center. */
const NEWS_MS = 7 * 24 * 60 * 60 * 1000;

/** What only matters before the class. */
const BEFORE_CLASS: ReadonlySet<NoticeKind> = new Set(["class_reminder", "personalized_to_assign"]);

/** Whether it still deserves a message over the screen: recent, and not of a class that began. */
export function isNews(notice: NoticeContent, createdAt: string, now: Date): boolean {
  if (now.getTime() - Date.parse(createdAt) > NEWS_MS) return false;
  const { data } = notice;
  if (!BEFORE_CLASS.has(notice.kind) || !("startsAt" in data)) return true;
  return `${data.date} ${data.startsAt}` > bogotaMoment(now);
}

/* -- Words ---------------------------------------------------------------------------- */

type Slot = { date: string; startsAt: string };

export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/** "Viernes 8 de enero, 16:00" */
const whenOf = (item: Slot) => `${longDay(item.date)}, ${item.startsAt}`;

/** "enero", "enero y febrero", "enero, febrero y marzo" */
export const monthsOf = (periods: readonly string[]) =>
  new Intl.ListFormat("es-CO", { type: "conjunction" }).format(periods.map((period) => monthName(period)));

/** "Viernes 8 de enero, 16:00", "Viernes 8 de enero al lunes 11 de enero" */
function whenAll(classes: readonly Slot[]): string {
  const [first] = classes;
  const last = classes[classes.length - 1];
  if (classes.length === 1) return whenOf(first);
  return first.date === last.date ? longDay(first.date) : `${longDay(first.date)} al ${lowerFirst(longDay(last.date))}`;
}

const groupsOf = (classes: readonly { groupName: string }[]) =>
  [...new Set(classes.map(({ groupName }) => groupName))].join(", ");

/** One class: its group and when. Several: the dates first, because a coach can have many groups. */
const classesOf = (classes: readonly (Slot & { groupName: string })[]) =>
  classes.length === 1 ? [groupsOf(classes), whenAll(classes)] : [whenAll(classes), groupsOf(classes)];

type People = { coachName: string | null; athleteName: string };

/** The other person of a personalized class; for an admin, both. */
const withWhom = (role: AppRole, { athleteName, ...coach }: People) =>
  joined(role === "athlete" ? null : athleteName, role === "coach" ? null : withCoach(coach));

/** "Antes: viernes 8 de enero, 16:00" */
const beforeOf = (item: Slot) => `Antes: ${lowerFirst(whenOf(item))}`;

/** "Desde el 1 de febrero" */
const sinceMonth = (month: string) => `Desde el 1 de ${monthName(month)}`;

const PERSONALIZED = "Clase personalizada";

/** For the notification center. */
export function noticeText(notice: NoticeContent, role: AppRole): NoticeText {
  switch (notice.kind) {
    case "class_reminder": {
      const { data } = notice;
      return {
        title: "Recordatorio de clase",
        detail: joined("groupName" in data ? data.groupName : personalizedLine(data), whenOf(data)),
      };
    }
    case "class_cancelled": {
      const { classes, reason, makeup } = notice.data;
      const one = classes.length === 1;
      return {
        title: one ? "Clase cancelada" : `${classes.length} clases canceladas`,
        detail: joined(...classesOf(classes), reason, makeup ? "Por reponer" : one ? "No se repone" : "No se reponen"),
      };
    }
    case "class_restored": {
      const { classes, hadMakeup } = notice.data;
      const one = classes.length === 1;
      return {
        title: one ? "La clase sí se hará" : `${classes.length} clases sí se harán`,
        detail: joined(...classesOf(classes), hadMakeup ? "Ya no hay reposición" : null),
      };
    }
    case "makeup_changed": {
      const { groupName, makeup, makeupDate, makeupStartsAt } = notice.data;
      const cancelled = `Por la clase del ${lowerFirst(longDay(notice.data.date))}`;
      if (makeupDate && makeupStartsAt) {
        return {
          title: "Reposición de clase",
          detail: joined(groupName, whenOf({ date: makeupDate, startsAt: makeupStartsAt }), cancelled),
        };
      }
      return {
        title: makeup ? "Reposición por programar" : "La clase no se repone",
        detail: joined(groupName, cancelled),
      };
    }
    case "personalized_booked":
      return {
        title: `${PERSONALIZED} agendada`,
        detail: joined(withWhom(role, notice.data), whenOf(notice.data)),
      };
    case "personalized_moved": {
      const { data } = notice;
      const moved = data.date !== data.wasDate || data.startsAt !== data.wasStartsAt;
      return {
        title: moved ? `${PERSONALIZED} cambiada` : "Cambio de entrenador",
        detail: joined(
          withWhom(role, data),
          whenOf(data),
          moved ? beforeOf({ date: data.wasDate, startsAt: data.wasStartsAt }) : null,
        ),
      };
    }
    case "personalized_cancelled": {
      const { data } = notice;
      if (data.otherCoach) {
        return { title: "Cambio de entrenador", detail: joined(withWhom(role, data), whenOf(data), "Ya no la das tú") };
      }
      const why = data.reason ?? (data.byAthlete ? "La canceló la deportista" : null);
      return { title: `${PERSONALIZED} cancelada`, detail: joined(withWhom(role, data), whenOf(data), why) };
    }
    case "personalized_to_assign": {
      const { data } = notice;
      return {
        title: data.soon ? "Una clase próxima sigue sin entrenador" : "Falta asignar un entrenador",
        detail: joined(
          data.athleteName,
          whenOf(data),
          data.wasDate && data.wasStartsAt ? beforeOf({ date: data.wasDate, startsAt: data.wasStartsAt }) : null,
          data.wasCoachName ? `Ya no la da ${data.wasCoachName}` : null,
        ),
      };
    }
    case "personalized_coach": {
      const { data } = notice;
      return {
        title: data.coachName && !data.wasCoachName ? "Ya tienes entrenador" : "Cambio de entrenador",
        detail: joined(withCoach(data), whenOf(data), data.wasCoachName ? `Antes: ${data.wasCoachName}` : null),
      };
    }
    case "payment_due": {
      const { periods } = notice.data;
      return {
        title: periods.length === 1 ? "Tienes un pago pendiente" : `Tienes ${periods.length} pagos pendientes`,
        detail: `De ${monthsOf(periods)}. Paga y sube el comprobante.`,
      };
    }
    case "payment_confirmed":
      return { title: "Pago confirmado", detail: `La academia confirmó tu pago de ${monthName(notice.data.period)}` };
    case "payment_rejected":
      return {
        title: "Sube el comprobante de nuevo",
        detail: joined(`Pago de ${monthName(notice.data.period)}`, notice.data.reason),
      };
    case "receipt_received":
      return {
        title: "Nuevo comprobante de pago",
        detail: joined(notice.data.athleteName, `Pago de ${monthName(notice.data.period)}`),
      };
    case "document_requested": {
      const { documents } = notice.data;
      return {
        title: documents.length === 1 ? "La academia te pide un documento" : `La academia te pide ${documents.length} documentos`,
        detail: joined(...documents.map(({ name }) => name)),
      };
    }
    case "group_timetable_changed": {
      const { groupName, slots, was } = notice.data;
      return {
        title: "Cambió el horario de tu grupo",
        detail: joined(groupName, timetableLabel(slots), `Antes: ${lowerFirst(timetableLabel(was))}`),
      };
    }
    // Who it is, only inside: the notice is the same on the phone.
    case "main_guardian_requested":
      return {
        title: "Cambio de acudiente principal",
        detail: "La academia lo pidió. Falta que el nuevo acudiente acepte los términos en la app.",
      };
    case "plan_price_changed": {
      const { from, wasCop, totalCop } = notice.data;
      return {
        title: "Cambia el valor de tu plan",
        detail: joined(`${sinceMonth(from)}: ${formatCop(totalCop)} al mes`, `Antes: ${formatCop(wasCop)}`),
      };
    }
  }
}

const REASON_INSIDE = "El motivo está en la app";
const shownReason = (reason: string) => (isPredefinedReason(reason) ? reason : REASON_INSIDE);

/** The notice without what a locked screen must not show: who the athlete is, and what was written by hand. */
function discreet(notice: NoticeContent): NoticeContent {
  switch (notice.kind) {
    case "class_cancelled":
      return { ...notice, data: { ...notice.data, reason: shownReason(notice.data.reason) } };
    case "personalized_booked":
      return { ...notice, data: { ...notice.data, athleteName: "" } };
    case "personalized_moved":
      return { ...notice, data: { ...notice.data, athleteName: "" } };
    case "personalized_to_assign":
      return { ...notice, data: { ...notice.data, athleteName: "" } };
    case "personalized_cancelled":
      return { ...notice, data: { ...notice.data, athleteName: "", reason: notice.data.reason && shownReason(notice.data.reason) } };
    case "payment_rejected":
      return { ...notice, data: { ...notice.data, reason: notice.data.reason && REASON_INSIDE } };
    case "receipt_received":
      return { ...notice, data: { ...notice.data, athleteName: "" } };
    default:
      return notice;
  }
}

/**
 * For the phone, which shows it without opening the app. Days go with their date, because it
 * can be read the day after; only the reminder of a class of `today` (in Bogotá) says "hoy",
 * since it never arrives after the class starts.
 */
export function pushText(notice: NoticeContent, role: AppRole, today: string): PushText {
  if (notice.kind === "class_reminder") {
    const { data } = notice;
    const day = data.date === today ? "hoy" : `el ${lowerFirst(longDay(data.date))}`;
    return {
      title: `Tienes clase ${day} a las ${data.startsAt}`,
      body: "groupName" in data ? data.groupName : personalizedLine(data),
    };
  }
  if (notice.kind === "document_requested") {
    const one = notice.data.documents.length === 1;
    return {
      title: noticeText(notice, role).title,
      body: `Mira ${one ? "cuál es y súbelo" : "cuáles son y súbelos"} en Mis documentos.`,
    };
  }
  if (notice.kind === "plan_price_changed") {
    return {
      title: noticeText(notice, role).title,
      body: `${sinceMonth(notice.data.from)}. Mira cuánto pagas en Mi plan.`,
    };
  }
  const { title, detail } = noticeText(discreet(notice), role);
  return { title, body: detail };
}

const paymentPath = (period: string) => `/deportista/pagos/${period.slice(0, 7)}`;

/** The screen that has the rest. */
export function noticeHref(notice: NoticeContent, role: AppRole): string {
  const home = ROLE_HOME[role];
  switch (notice.kind) {
    case "receipt_received":
      return `/admin/pagos/${notice.data.paymentId}`;
    case "payment_due":
      return notice.data.periods.length === 1 ? paymentPath(notice.data.periods[0]) : "/deportista/pagos";
    case "payment_confirmed":
    case "payment_rejected":
      return paymentPath(notice.data.period);
    case "personalized_booked":
    case "personalized_moved":
    case "personalized_cancelled":
    case "personalized_to_assign":
    case "personalized_coach":
      if (role === "admin") return ADMIN_PERSONALIZED.detail(notice.data.classId);
      if (role === "athlete") return ATHLETE_PERSONALIZED.detail(notice.data.classId);
      if (role === "coach" && !("otherCoach" in notice.data)) return coachClassPath(notice.data.classId);
      return home;
    case "class_reminder":
      return "classId" in notice.data ? ATHLETE_PERSONALIZED.detail(notice.data.classId) : MY_CLASSES_PATH;
    case "document_requested":
      return role === "admin" ? home : OWN_DOCUMENTS_PATH[role];
    case "group_timetable_changed":
      return role === "coach" ? AGENDA_PATH : MY_CLASSES_PATH;
    case "main_guardian_requested":
      return ONBOARDING_GUARDIAN_PATH;
    case "plan_price_changed":
      return MY_PLAN_PATH;
    // "Inicio" has the classes that changed, with their reason and make-up (L75).
    case "class_cancelled":
    case "class_restored":
    case "makeup_changed":
      return home;
  }
}

/** "hace 10 min", "hace 2 h", "hace 1 día", "hace 3 días", "30 de diciembre" */
export function agoLabel(at: string, now: Date): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(at).getTime()) / 60_000));
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 24 * 60) return `hace ${Math.floor(minutes / 60)} h`;
  const days = Math.floor(minutes / (24 * 60));
  if (days === 1) return "hace 1 día";
  if (days < 7) return `hace ${days} días`;
  return dayAndMonth(bogotaDate(new Date(at)));
}

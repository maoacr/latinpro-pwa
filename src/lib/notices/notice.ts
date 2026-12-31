import { z } from "zod";

import { type AppRole, ROLE_HOME } from "@/lib/auth/roles";
import { addDays, bogotaDate, dayAndMonth, longDay } from "@/lib/attendance/dates";
import { ATHLETE_PERSONALIZED, coachClassPath } from "@/lib/personalized/paths";
import { monthName } from "@/lib/plans/plan-choice";

/*
 * What a notice says (ADR-0039). The database stores the facts and this file puts them into
 * words twice: whole for the notification center, which only she opens, and discreet for the
 * phone, whose locked screen anyone can read: there it says that something changed and when,
 * never a name, a group, a reason or an amount.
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
const personalized = z.object({ classId: z.uuid(), coachName: z.string(), athleteName: z.string(), ...slot });
const payment = z.object({ paymentId: z.uuid(), period: date });

const contentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("class_reminder"),
    data: z.union([
      z.object({ groupId: z.uuid(), groupName: z.string(), ...slot }),
      z.object({ classId: z.uuid(), coachName: z.string(), ...slot }),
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
      /** The class goes on with another coach. */
      otherCoach: z.literal(true).optional(),
    }),
  }),
  z.object({ kind: z.literal("payment_due"), data: z.object({ periods: z.array(date).min(1) }) }),
  z.object({ kind: z.literal("payment_confirmed"), data: payment }),
  z.object({ kind: z.literal("payment_rejected"), data: payment.extend({ reason: z.string().nullish() }) }),
  z.object({ kind: z.literal("receipt_received"), data: payment.extend({ athleteName: z.string() }) }),
]);

export type NoticeContent = z.infer<typeof contentSchema>;
export type NoticeKind = NoticeContent["kind"];

export type NoticeText = { title: string; detail: string };
export type PushText = { title: string; body: string };

/** The facts of a notice, or null when they are not the ones of its kind. */
export function parseNotice(row: { kind: unknown; data: unknown }): NoticeContent | null {
  return contentSchema.safeParse({ kind: row.kind, data: row.data }).data ?? null;
}

/* -- Words ---------------------------------------------------------------------------- */

type Slot = { date: string; startsAt: string };

export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const joined = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

/** "Viernes 8 de enero, 16:00" */
const whenOf = (item: Slot) => `${longDay(item.date)}, ${item.startsAt}`;

/** "hoy a las 16:00", "mañana a las 16:00", "el viernes 8 de enero a las 16:00" */
function spokenWhen(item: Slot, today: string): string {
  const day =
    item.date === today ? "hoy" : item.date === addDays(today, 1) ? "mañana" : `el ${lowerFirst(longDay(item.date))}`;
  return `${day} a las ${item.startsAt}`;
}

/** "La clase de hoy a las 16:00", "La clase del viernes 8 de enero a las 16:00" */
const classOf = (item: Slot, today: string) => `La clase de ${spokenWhen(item, today)}`.replace(" de el ", " del ");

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

/** The other person of a personalized class. */
const withWhom = (role: AppRole, { coachName, athleteName }: { coachName: string; athleteName: string }) =>
  role === "coach" ? athleteName : `Con ${coachName}`;

const PERSONALIZED = "Clase personalizada";

/** For the notification center. */
export function noticeText(notice: NoticeContent, role: AppRole): NoticeText {
  switch (notice.kind) {
    case "class_reminder": {
      const { data } = notice;
      return {
        title: "Recordatorio de clase",
        detail: joined("groupName" in data ? data.groupName : `${PERSONALIZED} con ${data.coachName}`, whenOf(data)),
      };
    }
    case "class_cancelled": {
      const { classes, reason, makeup } = notice.data;
      return {
        title: classes.length === 1 ? "Clase cancelada" : `${classes.length} clases canceladas`,
        detail: joined(groupsOf(classes), whenAll(classes), reason, makeup ? "Por reponer" : "No se repone"),
      };
    }
    case "class_restored": {
      const { classes, hadMakeup } = notice.data;
      const one = classes.length === 1;
      return {
        title: one ? "La clase sí se hará" : `${classes.length} clases sí se harán`,
        detail: joined(groupsOf(classes), whenAll(classes), hadMakeup ? "Ya no hay reposición" : null),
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
          moved ? `Antes: ${lowerFirst(whenOf({ date: data.wasDate, startsAt: data.wasStartsAt }))}` : null,
        ),
      };
    }
    case "personalized_cancelled": {
      const { data } = notice;
      const why = data.otherCoach
        ? "La da otro entrenador"
        : (data.reason ?? (data.byAthlete ? "La canceló la deportista" : null));
      return { title: `${PERSONALIZED} cancelada`, detail: joined(withWhom(role, data), whenOf(data), why) };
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
  }
}

/** For the phone. `today` is the day in Bogotá when it is sent. */
export function pushText(notice: NoticeContent, today: string): PushText {
  switch (notice.kind) {
    case "class_reminder":
      return { title: "Recordatorio de clase", body: `Tienes clase ${spokenWhen(notice.data, today)}.` };
    case "class_cancelled": {
      const { classes } = notice.data;
      return classes.length === 1
        ? {
            title: "Clase cancelada",
            body: `${classOf(classes[0], today)} no se hará. Abre la app para ver el detalle.`,
          }
        : {
            title: "Clases canceladas",
            body: `Se cancelaron ${classes.length} clases. Abre la app para ver cuáles son.`,
          };
    }
    case "class_restored": {
      const { classes } = notice.data;
      return {
        title: "Cambio en tus clases",
        body:
          classes.length === 1
            ? `${classOf(classes[0], today)} sí se hará.`
            : `${classes.length} clases que estaban canceladas sí se harán.`,
      };
    }
    case "makeup_changed": {
      const { makeup, makeupDate, makeupStartsAt } = notice.data;
      if (makeupDate && makeupStartsAt) {
        return {
          title: "Reposición de clase",
          body: `Tu clase se repone ${spokenWhen({ date: makeupDate, startsAt: makeupStartsAt }, today)}.`,
        };
      }
      return {
        title: "Cambio en tus clases",
        body: makeup ? "La reposición de tu clase queda por programar." : "Una clase cancelada no se repone.",
      };
    }
    case "personalized_booked":
      return { title: `${PERSONALIZED} agendada`, body: `Tienes clase ${spokenWhen(notice.data, today)}.` };
    case "personalized_moved": {
      const { data } = notice;
      return data.date !== data.wasDate || data.startsAt !== data.wasStartsAt
        ? { title: `${PERSONALIZED} cambiada`, body: `Ahora es ${spokenWhen(data, today)}.` }
        : { title: "Cambio de entrenador", body: `${classOf(data, today)} tiene otro entrenador.` };
    }
    case "personalized_cancelled":
      return {
        title: `${PERSONALIZED} cancelada`,
        body: `${classOf(notice.data, today)} ${notice.data.otherCoach ? "la da otro entrenador" : "no se hará"}.`,
      };
    case "payment_due":
      return { title: "Pago pendiente", body: "Abre la app para pagar y subir el comprobante." };
    case "payment_confirmed":
      return { title: "Pago confirmado", body: "La academia confirmó tu pago." };
    case "payment_rejected":
      return { title: "Revisa tu pago", body: "Hay que subir el comprobante de nuevo. El motivo está en la app." };
    case "receipt_received":
      return { title: "Nuevo comprobante de pago", body: "Hay un comprobante por revisar." };
  }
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
      if (role === "athlete") return ATHLETE_PERSONALIZED.detail(notice.data.classId);
      if (role === "coach" && !("otherCoach" in notice.data)) return coachClassPath(notice.data.classId);
      return home;
    case "class_reminder":
      return "classId" in notice.data ? ATHLETE_PERSONALIZED.detail(notice.data.classId) : "/deportista/clases";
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

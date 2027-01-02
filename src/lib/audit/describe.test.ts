import { describe, expect, it } from "vitest";

import { DELETED_ACCOUNT, SYSTEM, auditEntries } from "./describe";
import type { AuditChange } from "./step";

const uuid = (k: string) => `00000000-0000-4000-8000-${k.padStart(12, "0")}`;
const [ADA, SOFIA, MATEO, ANA, LUIS] = ["a1", "b1", "b2", "c1", "c2"].map(uuid);
const [GROUP, OTHER_GROUP, PACKAGE, GYMNASTICS, CHEER] = ["f1", "f2", "d1", "e1", "e2"].map(uuid);

const NAMES = {
  [ADA]: "Ada Silva",
  [SOFIA]: "Sofía Ramírez",
  [MATEO]: "Mateo Gómez",
  [ANA]: "Ana Moreno",
  [LUIS]: "Luis Peña",
  [GROUP]: "Mañanas",
  [OTHER_GROUP]: "Tardes",
  [PACKAGE]: "Plan 8",
  [GYMNASTICS]: "Gimnasia artística",
  [CHEER]: "Porras",
};

const change = (action: string, entity: string, details: Record<string, unknown>, entityId: string | null = "1"): AuditChange => ({
  action,
  entity,
  entityId,
  details,
});
const inserted = (entity: string, row: object, id?: string) => change("insert", entity, { new: row }, id);
const deleted = (entity: string, row: object, id?: string) => change("delete", entity, { old: row }, id);
const updated = (entity: string, old: object, next: object, id?: string) =>
  change("update", entity, { old, new: { ...old, ...next } }, id);

/** "title | about" and its lines as they are read. */
function read(theme: string, changes: AuditChange[], actorId: string | null = ADA) {
  const [entry] = auditEntries(
    {
      entries: [{ id: 1, at: "2027-01-12T20:05:00Z", actorId, theme, changes }],
      names: NAMES,
      withoutLevels: [CHEER],
    },
    "2027-01-20",
  );
  return [
    [entry.title, entry.about].filter(Boolean).join(" | "),
    ...entry.lines.map(({ label, text, from, more }) => [`${label}: ${[from, text].filter(Boolean).join(" → ")}`, more].filter(Boolean).join(" > ")),
  ];
}

describe("who and when", () => {
  const photo = [change("profile.photo_set", "profiles", {}, SOFIA)];

  it("says who did it and about whom", () => {
    expect(read("account", photo)).toEqual(["Ada Silva cambió la foto | Sofía Ramírez"]);
  });

  it("does not repeat somebody who changes her own", () => {
    expect(read("account", photo, SOFIA)).toEqual(["Sofía Ramírez cambió la foto"]);
  });

  it("names the system and an account that is gone", () => {
    expect(read("account", photo, null)[0]).toBe(`${SYSTEM} cambió la foto | Sofía Ramírez`);
    expect(read("account", photo, uuid("99"))[0]).toBe(`${DELETED_ACCOUNT} cambió la foto | Sofía Ramírez`);
  });

  it.each([
    ["2027-01-20", "12 ene, 15:05"],
    ["2028-01-20", "12 ene 2027, 15:05"],
  ])("gives the hour of Bogotá, and the year when it is another one (%s)", (today, when) => {
    const [entry] = auditEntries(
      { entries: [{ id: 1, at: "2027-01-12T20:05:00Z", actorId: ADA, theme: "account", changes: photo }], names: NAMES, withoutLevels: [] },
      today,
    );
    expect(entry.when.replaceAll(" de ", " ")).toBe(when);
  });
});

describe("what never shows", () => {
  it("a table or an action that nobody has described has no values", () => {
    expect(read("secrets", [inserted("secrets", { password: "1234" })])).toEqual(["Ada Silva hizo un cambio"]);
    expect(read("account", [change("athlete.new_thing", "profiles", { secret: "x" }, SOFIA)])).toEqual([
      "Ada Silva cambió una cuenta de deportista | Sofía Ramírez",
    ]);
  });

  it("the limits of the login and the reason of a status", () => {
    expect(read("settings", [updated("settings", { value: 5 }, { value: 50 }, "lockout_user_max")])).toEqual([
      "Ada Silva cambió la configuración",
      "Otro ajuste: cambió",
    ]);
    const details = { previous_status: "active", reason_kind: "injury", reason: "Rodilla" };
    expect(read("account", [change("athlete.inactivated", "profiles", details, SOFIA)])).toEqual([
      "Ada Silva desactivó una cuenta de deportista | Sofía Ramírez",
      "Estado: Activa → Inactiva",
    ]);
  });

  it("the reason of a coach, which is between her and the academy", () => {
    const row = { coach_id: ANA, kind: "closed", from_date: "2027-01-15", to_date: "2027-01-15", starts_at: null, ends_at: null, reason: "Cita médica" };
    expect(read("closure", [inserted("hours_exceptions", row)], ANA)).toEqual([
      "Ana Moreno agregó un cierre",
      "Fecha: viernes 15 de enero",
      "Horas: todo el día",
    ]);
  });
});

describe("accounts", () => {
  it("a new athlete", () => {
    const details = {
      username: "sofia.ramirez",
      enrollments: [
        { discipline_id: GYMNASTICS, modality: "competitive", level: 0 },
        { discipline_id: CHEER, modality: "recreational", level: null },
      ],
      group_id: GROUP,
    };
    expect(read("account", [change("athlete.created", "profiles", details, SOFIA)])).toEqual([
      "Ada Silva creó una cuenta de deportista | Sofía Ramírez",
      "Usuario: sofia.ramirez",
      "Nivel: Prenivel, Porras",
      "Grupo: Mañanas",
    ]);
  });

  it("a coach who leaves has no state to tell", () => {
    expect(read("account", [change("coach.retired", "profiles", { previous_status: "active" }, ANA)])).toEqual([
      "Ada Silva dio de baja una cuenta de entrenador | Ana Moreno",
    ]);
  });

  it("the names in the order of the forms", () => {
    const old = { first_name: "Sofia", second_name: null, first_surname: "Ramírez", second_surname: "Díaz", is_minor: true };
    expect(
      read("account", [change("athlete.updated", "profiles", { old, new: { ...old, first_name: "Sofía", second_name: "Elena", is_minor: false } }, SOFIA)]),
    ).toEqual([
      "Ada Silva cambió los datos de la cuenta | Sofía Ramírez",
      "Nombre: Sofia Ramírez Díaz → Sofía Elena Ramírez Díaz",
      "Es adulta: No → Sí",
    ]);
  });

  it("a document, without its number", () => {
    const details = { previous_type: "RC", type: "TI", number_changed: true };
    expect(read("account", [change("athlete.document_corrected", "profiles", details, SOFIA)])).toEqual([
      "Ada Silva corrigió un documento de identidad | Sofía Ramírez",
      "Tipo: Registro civil → Tarjeta de identidad",
      "Número: cambió",
    ]);
  });

  it("of her data, which fields", () => {
    expect(
      read(
        "personal_data",
        [
          change("personal_data.updated", "profiles", { fields: ["address", "emergency_phone", "phone"] }, SOFIA),
          change("health_data.updated", "profiles", { fields: ["allergies", "injuries", "medical_conditions"] }, SOFIA),
          change("guardian.added", "profiles", { fields: ["full_name"], primary: true }, SOFIA),
          change("guardian.updated", "profiles", { fields: ["phone"], primary: false }, SOFIA),
        ],
        SOFIA,
      ),
    ).toEqual([
      "Sofía Ramírez cambió datos personales",
      "Contacto: dirección y celular",
      "Contacto de emergencia: celular",
      "Salud: alergias, lesiones y condiciones médicas",
      "Acudiente principal: se agregó",
      "Otro acudiente: celular",
    ]);
  });

  it("another main guardian: who asked for it, took it back, and when it happened (L102)", () => {
    const primary = { primary: true };
    const asked = (action: string) => read("personal_data", [change(action, "profiles", {}, SOFIA)]);
    expect(asked("guardian.change_requested")).toEqual(["Ada Silva pidió cambiar el acudiente principal | Sofía Ramírez"]);
    expect(asked("guardian.change_cancelled")).toEqual(["Ada Silva canceló el cambio de acudiente principal | Sofía Ramírez"]);
    expect(read("personal_data", [change("guardian.main_changed", "profiles", primary, SOFIA)], SOFIA)).toEqual([
      "Sofía Ramírez cambió datos personales",
      "Acudiente principal: ahora es otra persona",
    ]);
  });
});

describe("level, group and plan", () => {
  const scope = (level: number | null) => ({ modality: level === null ? "recreational" : "competitive", level });

  it("a level, as the artboard has it", () => {
    const details = { discipline_id: GYMNASTICS, old: scope(2), new: scope(3), effective_from: "2027-02-01" };
    expect(read("account", [change("athlete.enrollment_changed", "profiles", details, MATEO)])).toEqual([
      "Ada Silva cambió el nivel | Mateo Gómez",
      "Nivel: Nivel 2 → Nivel 3",
      "Desde: lunes 1 de febrero",
    ]);
  });

  it("the one the system applies, or the admin cancels", () => {
    const applied = change("level.scheduled_applied", "enrollments", { athlete_id: MATEO, old: scope(2), new: scope(null) });
    const row = updated("enrollments", { athlete_id: MATEO, ...scope(2) }, scope(null));
    expect(read("level", [row, applied], null)).toEqual([
      "El sistema aplicó un cambio de nivel programado | Mateo Gómez",
      "Nivel: Nivel 2 → Recreativo",
    ]);
    const cancelled = change("level.scheduled_cancelled", "profiles", { ...scope(4), effective_from: "2028-02-01" }, MATEO);
    expect(read("level", [deleted("enrollment_level_history", scope(4)), cancelled])).toEqual([
      "Ada Silva canceló un cambio de nivel programado | Mateo Gómez",
      "Nivel: Nivel 4",
      "Desde: martes 1 de febrero de 2028",
    ]);
  });

  it("one written straight in the database", () => {
    expect(read("level", [updated("enrollments", { athlete_id: MATEO, discipline_id: GYMNASTICS, ...scope(1) }, scope(5))], null)).toEqual([
      "El sistema cambió el nivel | Mateo Gómez",
      "Nivel: Nivel 1 → Nivel 5",
    ]);
    // Its history only says which enrollment; the database gives the name of the athlete for it.
    expect(read("level", [inserted("enrollment_level_history", { enrollment_id: MATEO, ...scope(1) })], null)).toEqual([
      "El sistema agregó un nivel | Mateo Gómez",
      "Nivel: Nivel 1",
    ]);
  });

  it("the group she leaves and the one she joins", () => {
    const old = { athlete_id: SOFIA, group_id: GROUP, from_date: "2027-01-01", to_date: null };
    const joined = inserted("athlete_group_memberships", { athlete_id: SOFIA, group_id: OTHER_GROUP, from_date: "2027-01-12" });
    expect(read("athlete_group_memberships", [updated("athlete_group_memberships", old, { to_date: "2027-01-11" }), joined])).toEqual([
      "Ada Silva cambió el grupo | Sofía Ramírez",
      "Grupo: Mañanas → Tardes",
      "Desde: martes 12 de enero",
    ]);
    expect(read("athlete_group_memberships", [joined])).toEqual([
      "Ada Silva asignó un grupo | Sofía Ramírez",
      "Grupo: Tardes",
      "Desde: martes 12 de enero",
    ]);
  });

  it("her plan", () => {
    const plan = { athlete_id: SOFIA, package_id: PACKAGE, personalized_qty: 0, effective_month: "2027-02-01" };
    expect(read("plan_selections", [inserted("plan_selections", plan)], SOFIA)).toEqual([
      "Sofía Ramírez eligió un plan",
      "Paquete: Plan 8",
      "Clases personalizadas: 0",
      "Desde: febrero de 2027",
    ]);
    expect(read("plan_selections", [updated("plan_selections", plan, { personalized_qty: 4 })], SOFIA)).toEqual([
      "Sofía Ramírez cambió el plan",
      "Clases personalizadas: 0 → 4",
      "Desde: febrero de 2027",
    ]);
  });
});

describe("money", () => {
  it("a payment", () => {
    const details = { athlete_id: SOFIA, from: "to_confirm", to: "confirmed" };
    expect(read("payments", [change("payment.confirmed", "payments", details)])).toEqual([
      "Ada Silva confirmó un pago | Sofía Ramírez",
      "Estado: Por confirmar → Confirmado",
    ]);
  });

  it("a receipt that expired, deleted by the system (ADR-0014)", () => {
    const details = { athlete_id: SOFIA, from: "confirmed", to: "confirmed" };
    expect(read("payments", [change("payment.receipt_deleted", "payments", details)], null)).toEqual([
      "El sistema eliminó un comprobante por antigüedad | Sofía Ramírez",
    ]);
  });

  it("one without a receipt says why (ADR-0037)", () => {
    const details = { athlete_id: SOFIA, from: "pending", to: "confirmed", note: "Pagó en efectivo" };
    expect(read("payments", [change("payment.manual_confirmed", "payments", details)])).toEqual([
      "Ada Silva confirmó un pago sin comprobante | Sofía Ramírez",
      "Estado: Pendiente → Confirmado",
      "Motivo: Pagó en efectivo",
    ]);
  });

  it("a charge that is adjusted", () => {
    const details = {
      athlete_id: SOFIA,
      period: "2027-01-01",
      old: { classes_included: 4, total_cop: 90000 },
      new: { classes_included: 4, total_cop: 60000 },
      reason: "Acuerdo",
    };
    expect(read("monthly_charges", [change("charge.adjusted", "monthly_charges", details)])).toEqual([
      "Ada Silva ajustó un cobro | Sofía Ramírez",
      "Mes: enero de 2027",
      "Valor: $90.000 → $60.000",
      "Motivo: Acuerdo",
    ]);
  });

  it("a package and the prices of the personalized classes", () => {
    const row = { name: "Plan 8", discipline_id: GYMNASTICS, modality: "competitive", level: 2, classes_per_month: 8, price_cop: 120000, active: true };
    expect(read("packages", [inserted("packages", row)])).toEqual([
      "Ada Silva creó un paquete | Plan 8",
      "Clases al mes: 8",
      "Precio: $120.000",
      "Activo: Sí",
      "Nivel: Nivel 2",
    ]);
    expect(read("packages", [updated("packages", row, { price_cop: 130000, active: false })])).toEqual([
      "Ada Silva cambió un paquete | Plan 8",
      "Precio: $120.000 → $130.000",
      "Activo: Sí → No",
    ]);
    expect(read("personalized_tiers", [updated("personalized_tiers", { quantity: 4, price_cop: 160000 }, { price_cop: 150000 })])).toEqual([
      "Ada Silva cambió un paquete de personalizadas | 4 clases",
      "Precio: $160.000 → $150.000",
    ]);
    expect(read("unit_price", [updated("settings", { value: 45000 }, { value: 50000 }, "personalized_unit_price_cop")])).toEqual([
      "Ada Silva cambió el precio de la clase personalizada",
      "Precio: $45.000 → $50.000",
    ]);
  });

  it("a Bre-B key, before and after", () => {
    const row = { label: "Principal", key: "@uno", account_holder: null, active: true };
    expect(read("breb_keys", [updated("breb_keys", row, { key: "@dos", account_holder: "Latin Pro" })])).toEqual([
      "Ada Silva cambió una llave Bre-B | Principal",
      "Llave: @uno → @dos",
      "Titular: Sin dato → Latin Pro",
    ]);
    expect(read("breb_keys", [deleted("breb_keys", row), deleted("breb_keys", { ...row, key: "@dos" })])[0]).toBe(
      "Ada Silva eliminó 2 llaves Bre-B",
    );
  });
});

describe("groups, hours and classes", () => {
  const slot = (weekday: number, startsAt = "15:30:00") => ({ group_id: GROUP, weekday, starts_at: startsAt, ends_at: "17:30:00" });
  const group = { name: "Mañanas", coach_id: ANA, discipline_id: GYMNASTICS, levels: [2, 3], recreational: false };

  it("a group with its schedule", () => {
    expect(read("group", [inserted("groups", group), inserted("schedules", slot(1)), inserted("schedules", slot(3))])).toEqual([
      "Ada Silva creó un grupo | Mañanas",
      "Entrenador: Ana Moreno",
      "Nivel: Niveles 2 y 3",
      "Horario: Lunes y miércoles de 15:30 a 17:30",
    ]);
  });

  it("what changes of it", () => {
    expect(
      read("group", [
        updated("groups", group, { coach_id: LUIS, levels: [2, 3, 4] }),
        deleted("schedules", slot(1)),
        inserted("schedules", slot(2)),
      ]),
    ).toEqual([
      "Ada Silva cambió un grupo | Mañanas",
      "Entrenador: Ana Moreno → Luis Peña",
      "Nivel: Niveles 2 y 3 → Niveles 2 a 4",
      "Se quitó: Lunes de 15:30 a 17:30",
      "Se agregó: Martes de 15:30 a 17:30",
    ]);
    expect(read("group", [inserted("schedules", slot(2))])[0]).toBe("Ada Silva cambió un grupo | Mañanas");
  });

  it("the athletes who stay without it", () => {
    const member = (athlete: string) => deleted("athlete_group_memberships", { group_id: GROUP, athlete_id: athlete });
    expect(read("group", [deleted("groups", group), member(SOFIA), member(MATEO)]).at(-1)).toBe("Quedaron sin grupo: 2 deportistas");
  });

  it("the week of the academy and of a coach", () => {
    expect(read("hours", [inserted("weekly_hours", { ...slot(6, "08:00:00"), coach_id: null })])).toEqual([
      "Ada Silva cambió el horario | La academia",
      "Se agregó: Sábado de 08:00 a 17:30",
    ]);
    expect(read("hours", [inserted("coaches_without_personalized", { id: ANA }, ANA)])).toEqual([
      "Ada Silva cambió el horario | Ana Moreno",
      "Clases personalizadas: no da",
    ]);
  });

  it("a closure with the classes it takes away", () => {
    const closure = { coach_id: null, kind: "closed", from_date: "2027-01-15", to_date: "2027-01-16", starts_at: "08:00:00", ends_at: "12:00:00", reason: "Clima" };
    const lost = { group_id: GROUP, class_date: "2027-01-15", starts_at: "08:00:00", makeup: true, makeup_date: null, reason: "Clima" };
    expect(read("closure", [inserted("hours_exceptions", closure), inserted("cancelled_group_classes", lost)])).toEqual([
      "Ada Silva agregó un cierre | La academia",
      "Fecha: del viernes 15 de enero al sábado 16 de enero",
      "Horas: 08:00 a 12:00",
      "Motivo: Clima",
      "Mañanas: viernes 15 de enero, 08:00 · reposición: por programar",
    ]);
    expect(
      read("closure", [updated("cancelled_group_classes", lost, { makeup_date: "2027-01-23", makeup_starts_at: "10:00:00" })]),
    ).toEqual([
      "Ada Silva cambió la reposición de una clase",
      "Mañanas: viernes 15 de enero, 08:00 · reposición: sábado 23 de enero, 10:00",
    ]);
  });

  it("the attendance of a class, and who was corrected", () => {
    const mark = (athlete: string, status: string) => ({ group_name: "Mañanas", class_date: "2027-01-12", starts_at: "15:30:00", athlete_id: athlete, status });
    expect(
      read(
        "attendance",
        [inserted("attendance", mark(SOFIA, "present")), inserted("attendance", mark(MATEO, "present")), updated("attendance", mark(MATEO, "present"), { status: "absent" })],
        ANA,
      ),
    ).toEqual([
      "Ana Moreno marcó la asistencia | Mañanas · martes 12 de enero, 15:30",
      "Asiste: Sofía Ramírez, Mateo Gómez",
      "Mateo Gómez: Asiste → No asiste",
    ]);
    expect(read("attendance", [deleted("attendance", mark(SOFIA, "present"))])).toEqual([
      "Ada Silva quitó la asistencia | Mañanas · martes 12 de enero, 15:30",
      "Se quitó: Sofía Ramírez",
    ]);
    const whole = Array.from({ length: 6 }, () => inserted("attendance", mark(SOFIA, "absent")));
    expect(read("attendance", whole, ANA)[1]).toBe(`No asiste: 6 deportistas > ${Array(6).fill("Sofía Ramírez").join(", ")}`);
  });

  it("the personalized classes, one or the ones a closure takes", () => {
    const row = { athlete_id: SOFIA, coach_id: ANA, class_date: "2027-01-15", starts_at: "09:00:00", status: "scheduled", attendance: null };
    const cancel = (athlete: string) => updated("personalized_classes", { ...row, athlete_id: athlete }, { status: "cancelled", cancel_reason: "Está enferma" });
    expect(read("personalized_classes", [inserted("personalized_classes", row)], SOFIA)).toEqual([
      "Sofía Ramírez agendó una clase personalizada",
      "Clase: viernes 15 de enero, 09:00",
      "Entrenador: Ana Moreno",
    ]);
    expect(read("personalized_classes", [updated("personalized_classes", row, { starts_at: "10:00:00", coach_id: LUIS })], SOFIA)).toEqual([
      "Sofía Ramírez movió una clase personalizada",
      "Clase: viernes 15 de enero, 09:00 → viernes 15 de enero, 10:00",
      "Entrenador: Ana Moreno → Luis Peña",
    ]);
    // The academy assigns the coach later (L109).
    const waiting = { ...row, coach_id: null };
    expect(read("personalized_classes", [inserted("personalized_classes", waiting)], SOFIA)).toHaveLength(2);
    expect(read("personalized_classes", [updated("personalized_classes", waiting, { coach_id: ANA })])).toEqual([
      "Ada Silva asignó el entrenador de una clase personalizada | Sofía Ramírez",
      "Clase: viernes 15 de enero, 09:00",
      "Entrenador: Sin asignar → Ana Moreno",
    ]);
    expect(read("personalized_classes", [updated("personalized_classes", row, { coach_id: LUIS })])[0]).toMatch(/cambió el entrenador/);
    expect(read("personalized_classes", [updated("personalized_classes", row, { coach_id: null })])[0]).toMatch(/quitó el entrenador/);
    expect(read("personalized_classes", [updated("personalized_classes", row, { starts_at: "10:00:00", coach_id: null })]).at(-1)).toBe(
      "Entrenador: Ana Moreno → Sin asignar",
    );
    expect(read("personalized_classes", [cancel(SOFIA)], SOFIA).join()).not.toContain("enferma");
    expect(read("personalized_classes", [cancel(SOFIA), cancel(MATEO)])).toEqual([
      "Ada Silva canceló clases personalizadas",
      "Sofía Ramírez: viernes 15 de enero, 09:00",
      "Mateo Gómez: viernes 15 de enero, 09:00",
    ]);
    expect(read("personalized_classes", [updated("personalized_classes", row, { attendance: "present" })], ANA).at(-1)).toBe("Asistencia: Asiste");
  });

  it("credits that come alone", () => {
    expect(read("personalized_credit_entries", [inserted("personalized_credit_entries", { athlete_id: SOFIA, quantity: 2, period: "2027-01-01" })])).toEqual([
      "Ada Silva cambió créditos de clases personalizadas | Sofía Ramírez",
      "Créditos: 2 · enero de 2027",
    ]);
  });
});

describe("documents and settings", () => {
  it("what is asked and what is delivered", () => {
    expect(
      read("requested_documents", [change("requested_document.renamed", "requested_documents", { name: "Carné EPS", previous: "EPS" })]),
    ).toEqual(["Ada Silva cambió el nombre de un documento | Carné EPS", "Nombre: EPS → Carné EPS"]);
    expect(read("documents", [change("document.uploaded", "documents", { name: "EPS", size_bytes: 1 }, SOFIA)], SOFIA)).toEqual([
      "Sofía Ramírez subió un documento",
      "Documento: EPS",
    ]);
    expect(read("documents", [change("person.documents_deleted", "documents", { count: 3, reason: "retired" }, SOFIA)], null)).toEqual([
      "El sistema eliminó todos los documentos | Sofía Ramírez",
      "Archivos: 3",
      "Motivo: la cuenta quedó Retirada",
    ]);
    expect(read("documents", [change("documents.all_deleted", "documents", { audience: "coach", count: 9 }, null)])).toEqual([
      "Ada Silva eliminó los documentos de todos | Entrenadores",
      "Archivos: 9",
    ]);
  });

  it("the rules, with the words of their options", () => {
    expect(
      read("settings", [
        inserted("payment_due_days", { from_month: "2027-02-01", last_day: 8 }),
        updated("settings", { value: 7 }, { value: 1 }, "attendance_coach_days"),
        updated("settings", { value: 60 }, { value: 120 }, "class_reminder_lead_minutes"),
      ]),
    ).toEqual([
      "Ada Silva cambió la configuración",
      "Último día de pago: día 8, desde febrero de 2027",
      "Plazo para marcar asistencia: 7 días → el mismo día",
      "Recordatorio de clase: 1 hora antes → 2 horas antes",
    ]);
  });

  it("a discipline", () => {
    expect(read("disciplines", [updated("disciplines", { name: "Porras", active: false }, { active: true })], null)).toEqual([
      "El sistema cambió una disciplina | Porras",
      "Activa: No → Sí",
    ]);
  });
});

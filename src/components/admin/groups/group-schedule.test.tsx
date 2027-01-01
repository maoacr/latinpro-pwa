import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ScheduleGroup } from "@/lib/groups/groups";
import type { Weekday } from "@/lib/groups/week";
import type { GroupClassChange, HoursException } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { type AgendaSource, weekAgenda } from "@/lib/schedule/agenda";

import { GroupSchedule } from "./group-schedule";

/** Wednesday, December 30, 2026. */
const TODAY = "2026-12-30";
const THIS_MONDAY = "2026-12-28";

const group = (override: Partial<ScheduleGroup> = {}): ScheduleGroup => ({
  id: "g1",
  name: "Nivel 2 tarde",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  levels: [2],
  recreational: false,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [{ weekday: 3, startsAt: "15:30", endsAt: "17:30" }],
  athletes: 12,
  ...override,
});

const SAME_HOUR = [
  group({ id: "g3", name: "Nivel 3", levels: [3], athletes: 1 }),
  group({ id: "g5", name: "Nivel 5", levels: [5], coachId: "c2", coachName: "Ana Díaz", athletes: 4 }),
  group(),
];

function show(source: Partial<AgendaSource<ScheduleGroup>>, day: Weekday, monday = THIS_MONDAY) {
  const all = { groups: [], changes: [], exceptions: [], personalized: [], ...source };
  const days = weekAgenda(all, { monday, today: TODAY });
  return render(<GroupSchedule groups={all.groups} days={days} day={day} monday={monday} today={TODAY} />);
}

describe("GroupSchedule ('Admin · … · horarios')", () => {
  it("offers the seven days and marks the current one", () => {
    show({ groups: [group()] }, 3);
    const days = within(screen.getByRole("group", { name: "Día" })).getAllByRole("link");
    expect(days.map((day) => day.textContent)).toEqual(["Lun28", "Mar29", "Mié30", "Jue31", "Vie1", "Sáb2", "Dom3"]);
    expect(days[2]).toHaveAttribute("aria-current", "true");
    expect(days[2]).toHaveAccessibleName("Miércoles 30 de diciembre");
    expect(days[5]).toHaveAttribute("href", "/admin/horarios?dia=6");
  });

  it("shows the groups of the same hours in one card, by coach, with no clash warning (L65)", () => {
    show({ groups: SAME_HOUR }, 3);
    const block = within(screen.getByRole("region", { name: "Clases de 15:30 a 17:30" }));
    expect(block.getByText("3 grupos · 17 deportistas")).toBeInTheDocument();
    expect(block.getAllByRole("heading", { level: 4 }).map((coach) => coach.textContent)).toEqual([
      "Ana Díaz",
      "Laura Pérez",
    ]);
    // The meta does not repeat a name that already is the level.
    expect(block.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Nivel 54 deportistasEditar",
      "Nivel 2 tardeNivel 2 · 12 deportistasEditar",
      "Nivel 31 deportistaEditar",
    ]);
    expect(block.getByRole("link", { name: "Editar Nivel 2 tarde" })).toHaveAttribute("href", "/admin/horarios/g1");
    expect(screen.queryByText(/Choque/)).toBeNull();
  });

  it("separates the hours of the day, in order", () => {
    const groups = [
      group({ id: "late", name: "Nivel 1 avanzado", slots: [{ weekday: 3, startsAt: "17:30", endsAt: "19:30" }] }),
      group(),
      group({ id: "other", name: "Otro día", slots: [{ weekday: 4, startsAt: "08:00", endsAt: "09:00" }] }),
    ];
    show({ groups }, 3);
    const day = within(screen.getByRole("region", { name: "Miércoles 30 de diciembre" }));
    expect(day.getAllByRole("heading", { level: 3 }).map((hours) => hours.textContent)).toEqual([
      "15:30 a 17:30",
      "17:30 a 19:30",
    ]);
    expect(day.queryByText("Otro día")).toBeNull();
  });

  it("shows the whole week by day, one card per time", () => {
    show({ groups: SAME_HOUR }, 1);
    const week = within(screen.getByRole("region", { name: "Semana" }));
    expect(week.getAllByRole("heading", { level: 3 })).toHaveLength(7);
    expect(week.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "15:30 a 17:30Ana DíazNivel 5Laura PérezNivel 2 tardeNivel 3",
    ]);
  });

  it("says when the day has no classes, keeping the filter", () => {
    show({ groups: [group()] }, 7);
    expect(screen.getByText("No hay clases este día.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Día" })).toBeInTheDocument();
  });

  it("shows the designed empty state without groups", () => {
    show({ groups: [] }, 1);
    expect(screen.getByRole("heading", { name: "Aún no hay grupos" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Día" })).toBeNull();
    expect(screen.getByRole("link", { name: "Nuevo grupo" })).toHaveAttribute("href", "/admin/horarios/nuevo");
  });
});

describe("everything of the week in one calendar (ADR-0038)", () => {
  const newYear: HoursException = {
    id: "e1",
    kind: "closed",
    fromDate: "2027-01-01",
    toDate: "2027-01-01",
    startsAt: null,
    endsAt: null,
    reason: "Año Nuevo",
  };
  const change: GroupClassChange = {
    id: "x1",
    groupId: "g1",
    groupName: "Nivel 2 tarde",
    date: "2027-01-01",
    startsAt: "15:30",
    endsAt: "17:30",
    reason: "Año Nuevo",
    makeup: true,
    makeupDate: "2027-01-02",
    makeupStartsAt: "08:00",
    makeupEndsAt: "10:00",
  };
  const booked: PersonalizedClass = {
    id: "p1",
    athleteId: "a1",
    athleteName: "Sofía Ramírez",
    coachId: "c2",
    coachName: "Ana Díaz",
    date: "2027-01-02",
    startsAt: "10:00",
    endsAt: "11:00",
    status: "scheduled",
    attendance: null,
    movedFrom: null,
    cancelReason: null,
    cancelledByAthlete: false,
    canChange: true,
    noticeHours: 24,
  };
  const source = {
    groups: [group({ slots: [{ weekday: 5, startsAt: "15:30", endsAt: "17:30" }] })],
    changes: [change],
    exceptions: [newYear],
    personalized: [booked],
  };

  it("says why the academy closes and marks the classes it cancels, without repeating the reason", () => {
    show(source, 5);
    const day = within(screen.getByRole("region", { name: "Viernes 1 de enero" }));
    expect(day.getByRole("note")).toHaveTextContent("La academia cierra · Todo el día · Año Nuevo");
    expect(day.getByText("1 cancelada")).toBeInTheDocument();
    expect(day.getByRole("listitem")).toHaveTextContent(
      "Nivel 2 tardeNivel 2 · 12 deportistasSe repone el sábado 2 de enero · 08:00 a 10:00CanceladaEditar",
    );
  });

  it("puts the make-up and the personalized classes in the order of the day", () => {
    show(source, 6);
    const day = within(screen.getByRole("region", { name: "Sábado 2 de enero" }));
    expect(day.getAllByRole("heading", { level: 3 }).map((hours) => hours.textContent)).toEqual([
      "08:00 a 10:00",
      "10:00 a 11:00",
    ]);
    expect(day.getByText("Repone la clase del viernes 1 de enero")).toBeInTheDocument();
    const link = day.getByRole("link", { name: /Sofía Ramírez/ });
    expect(link).toHaveTextContent("Sofía RamírezCon Ana DíazAgendada");
    expect(link).toHaveAttribute("href", "/admin/personalizados/p1");
  });

  it("shows the same in the week, each day leading to its detail", () => {
    show(source, 3);
    const week = within(screen.getByRole("region", { name: "Semana" }));
    expect(week.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "CerradaAño Nuevo",
      "15:30 a 17:30Laura PérezNivel 2 tardeCancelada",
      "08:00 a 10:00Laura PérezNivel 2 tardeReposición",
      "10:00 a 11:00PersonalizadaSofía RamírezCon Ana Díaz",
    ]);
    expect(week.getByRole("link", { name: "Sábado 2 de enero" })).toHaveAttribute("href", "/admin/horarios?dia=6");
  });

  it("says once that every class of an hour is cancelled", () => {
    const friday = { slots: [{ weekday: 5 as const, startsAt: "15:30", endsAt: "17:30" }] };
    show({ groups: [group(friday), group({ ...friday, id: "g3", name: "Nivel 3", levels: [3] })], exceptions: [newYear] }, 3);
    const week = within(screen.getByRole("region", { name: "Semana" }));
    expect(week.getByText(/15:30/).closest("li")).toHaveTextContent("15:30 a 17:30CanceladaLaura PérezNivel 2 tardeNivel 3");
  });

  it("goes to the following weeks and back, never to the past ones", () => {
    const { unmount } = show(source, 3);
    expect(screen.getByRole("heading", { name: "28 de diciembre al 3 de enero" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Semana anterior" })).toBeNull();
    expect(screen.getByRole("link", { name: "Semana siguiente" })).toHaveAttribute("href", "/admin/horarios?semana=2027-01-04");
    unmount();
    show(source, 1, "2027-01-04");
    expect(screen.getByRole("link", { name: "Semana anterior" })).toHaveAttribute("href", "/admin/horarios");
    expect(screen.getByRole("link", { name: "Volver a esta semana" })).toHaveAttribute("href", "/admin/horarios");
    const days = within(screen.getByRole("group", { name: "Día" }));
    expect(days.getByRole("link", { name: "Martes 5 de enero" })).toHaveAttribute(
      "href",
      "/admin/horarios?semana=2027-01-04&dia=2",
    );
  });

  it("shows the personalized classes also before there is any group", () => {
    show({ personalized: [booked] }, 6);
    expect(screen.queryByRole("heading", { name: "Aún no hay grupos" })).toBeNull();
    expect(screen.getByRole("region", { name: "Personalizadas de 10:00 a 11:00" })).toBeInTheDocument();
  });
});

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ScheduleGroup } from "@/lib/groups/groups";
import type { Weekday } from "@/lib/groups/week";
import type { GroupClassChange, HoursException } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { weekAgenda } from "@/lib/schedule/agenda";
import { parseMyClasses } from "@/lib/schedule/my-classes";

import { AthleteClasses, NO_CLASSES_DAY, NOTHING_BOOKED } from "./athlete-classes";
import { CoachAgenda } from "./coach-agenda";
import { COACH_HOURS_SUBTITLE, CoachHours, NO_HOURS_TITLE } from "./coach-hours";
import { CHANGES_TITLE } from "./class-changes";
import { EMPTY_DAY } from "./agenda-day";
import { EMPTY_TITLE } from "./empty-classes";
import { ARRIVE_EARLY, GroupClassDetail } from "./group-class-detail";

const novice: ScheduleGroup = {
  id: "g1",
  name: "Nivel 1 novato",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  levels: [1],
  recreational: false,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [
    { weekday: 1, startsAt: "15:30", endsAt: "17:30" },
    { weekday: 3, startsAt: "15:30", endsAt: "17:30" },
  ],
  athletes: 8,
};
const cheer: ScheduleGroup = {
  ...novice,
  id: "g2",
  name: "Porras",
  discipline: "Porras",
  hasLevels: false,
  levels: [],
  recreational: true,
  slots: [{ weekday: 1, startsAt: "15:30", endsAt: "17:30" }],
  athletes: 14,
};

type Shown = { groups: ScheduleGroup[]; personalized?: PersonalizedClass[]; changes?: GroupClassChange[]; exceptions?: HoursException[] };

/** The coach's agenda of the week of December 28. */
function Coach({ groups, personalized = [], changes = [], exceptions = [], day, today }: Shown & { day: Weekday; today: string }) {
  const days = weekAgenda({ groups, changes, exceptions, personalized }, { monday: "2026-12-28", today });
  return <CoachAgenda days={days} personalized={personalized} changes={changes} day={day} today={today} />;
}

/** "Mis clases" on Wednesday, December 30, 2026, with the given address. */
function Athlete({ groups, personalized = [], changes = [], exceptions = [], toBook = 0, params = {} }: Shown & { toBook?: number; params?: Record<string, string> }) {
  const view = parseMyClasses(params, "2026-12-30");
  const days = weekAgenda({ groups, changes, exceptions, personalized }, view);
  return <AthleteClasses view={view} days={days} changes={changes} personalized={personalized} toBook={toBook} />;
}

/** Friday, January 1: closed, and made up on Saturday the 9th. */
const cancelledClass: GroupClassChange = {
  id: "x1",
  groupId: "g1",
  groupName: "Nivel 1 novato",
  date: "2027-01-01",
  startsAt: "15:30",
  endsAt: "17:30",
  reason: "Año Nuevo",
  makeup: true,
  makeupDate: "2027-01-09",
  makeupStartsAt: "10:00",
  makeupEndsAt: "12:00",
};
const booked: PersonalizedClass = {
  id: "p1",
  athleteId: "a1",
  athleteName: "Sofía Ramírez",
  coachId: "c1",
  coachName: "Laura Pérez",
  date: "2027-01-02",
  startsAt: "09:00",
  endsAt: "10:00",
  status: "scheduled",
  attendance: null,
  movedFrom: null,
  cancelReason: null,
  cancelledByAthlete: false,
  canChange: true,
  noticeHours: 24,
};

describe("CoachAgenda ('Entrenador · … · agenda')", () => {
  // Wednesday, December 30, 2026.
  const today = "2026-12-30";

  it("shows the levels she leads at once in one card, without her name", () => {
    render(<Coach groups={[cheer, novice]} day={1} today={today} />);
    const block = within(screen.getByRole("region", { name: "Clases de 15:30 a 17:30" }));
    expect(block.getByText("2 grupos · 22 deportistas")).toBeInTheDocument();
    expect(block.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Nivel 1 novatoNivel 1 · 8 deportistasPasar asistencia",
      "Porras14 deportistasPasar asistencia",
    ]);
    expect(screen.queryByText("Laura Pérez")).toBeNull();
    expect(screen.queryByRole("link", { name: /Editar/ })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Martes 29 de diciembre" })[0]).toHaveAttribute("href", "/entrenador/agenda?dia=2");
  });

  it("leads each class of this week up to today to its attendance, and not the coming ones", () => {
    const { rerender } = render(<Coach groups={[novice]} day={1} today={today} />);
    const link = () => screen.queryByRole("link", { name: "Pasar asistencia de Nivel 1 novato" });
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-28_1530");
    rerender(<Coach groups={[novice]} day={3} today={today} />);
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-30_1530");
    rerender(<Coach groups={[novice]} day={3} today="2026-12-29" />);
    expect(link()).toBeNull();
  });

  it("shows the empty state without groups", () => {
    render(<Coach groups={[]} day={1} today={today} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });
});

describe("personalized classes and changes in the coach's agenda (ADR-0038)", () => {
  const today = "2026-12-30";
  const next = { ...booked, id: "p2", date: "2027-01-16" };

  it("puts the ones of the day in their hour and the ones of the next weeks apart", () => {
    render(<Coach groups={[novice]} changes={[]} personalized={[booked, next]} day={6} today={today} />);
    const day = within(screen.getByRole("region", { name: "Personalizadas de 09:00 a 10:00" }));
    expect(day.getByRole("link")).toHaveAttribute("href", "/entrenador/agenda/personalizadas/p1");
    expect(day.getByRole("link")).toHaveTextContent("Sofía RamírezAgendada");
    const following = within(screen.getByRole("region", { name: "Próximas personalizadas" }));
    expect(following.getAllByRole("link")).toHaveLength(1);
  });

  it("does not call empty a day that only has personalized classes", () => {
    const { rerender } = render(
      <Coach groups={[novice]} changes={[]} personalized={[booked]} day={6} today={today} />,
    );
    expect(screen.queryByText(EMPTY_DAY)).toBeNull();
    rerender(<Coach groups={[novice]} changes={[]} personalized={[booked]} day={7} today={today} />);
    expect(screen.getByText(EMPTY_DAY)).toBeInTheDocument();
  });

  it("shows them to a coach without groups, and says what changed", () => {
    render(<Coach groups={[]} changes={[cancelledClass]} personalized={[next]} day={3} today={today} />);
    expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent(
      "Viernes 1 de enero · 15:30 a 17:30Nivel 1 novato · Año NuevoSe repone el sábado 9 de enero · 10:00 a 12:00",
    );
  });

  it("says first which personalized class was cancelled, with whom and by whom", () => {
    const byAcademy = { ...booked, status: "cancelled" as const, cancelReason: "Festivo" };
    const byAthlete = { ...next, status: "cancelled" as const, cancelledByAthlete: true };
    render(<Coach groups={[]} personalized={[byAcademy, byAthlete]} day={3} today={today} />);
    const rows = within(screen.getByRole("region", { name: CHANGES_TITLE })).getAllByRole("link");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Sábado 2 de enero · 09:00 a 10:00Clase personalizada con Sofía RamírezMotivo: FestivoCancelada",
      "Sábado 16 de enero · 09:00 a 10:00Clase personalizada con Sofía RamírezLa canceló la deportista.Cancelada",
    ]);
    expect(rows[0]).toHaveAttribute("href", "/entrenador/agenda/personalizadas/p1");
  });
});

describe("AthleteClasses (''Deportista · … · mis clases')", () => {
  it("lists her classes in week order with the day, the hours and the group", () => {
    render(<Athlete groups={[novice]} />);
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Lunes · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
      "Miércoles · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
    ]);
  });

  it("names Porras once", () => {
    render(<Athlete groups={[cheer]} />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Lunes · 15:30 a 17:30Porras");
  });

  it("shows the designed empty state while she has no group", () => {
    render(<Athlete groups={[]} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });

  it("marks the class cancelled this week and says when it is made up", () => {
    const friday = { ...novice, slots: [{ weekday: 5 as const, startsAt: "15:30", endsAt: "17:30" }] };
    render(<Athlete groups={[friday]} changes={[cancelledClass]} personalized={[]} />);
    expect(within(screen.getByRole("region", { name: "Clases de grupo" })).getByRole("listitem")).toHaveTextContent("Cancelada");
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent("Se repone el sábado 9 de enero");
  });

  it("lists her personalized classes, and offers to book the ones she has left", () => {
    render(<Athlete groups={[novice]} changes={[]} personalized={[booked]} toBook={2} />);
    const section = within(screen.getByRole("region", { name: "Clases personalizadas" }));
    expect(section.getByRole("link")).toHaveTextContent("Sábado 2 de enero · 09:00 a 10:00Con Laura Pérez");
    expect(screen.getByRole("link", { name: "Agendar clase" })).toHaveAttribute(
      "href",
      "/deportista/clases/personalizadas/agendar",
    );
  });

  it("tells her when the academy cancelled one, with the reason", () => {
    const cancelled = { ...booked, status: "cancelled" as const, cancelReason: "La entrenadora está enferma" };
    render(<Athlete groups={[]} changes={[]} personalized={[cancelled]} />);
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent("La entrenadora está enferma");
  });
});

describe("'Lista' and 'Semana' of 'mis clases' (brief 4.2)", () => {
  const novato = { groups: [novice], personalized: [booked], toBook: 1 };

  it("keeps the kind of class when the view changes", () => {
    render(<Athlete {...novato} params={{ ver: "grupales" }} />);
    const views = within(screen.getByRole("group", { name: "Vista" }));
    expect(views.getByRole("link", { name: "Lista" })).toHaveAttribute("aria-current", "true");
    expect(views.getByRole("link", { name: "Semana" })).toHaveAttribute("href", "/deportista/clases?vista=semana&ver=grupales&dia=3");
    expect(screen.queryByRole("region", { name: "Clases personalizadas" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Agendar clase" })).toBeNull();
  });

  it("shows only her personalized classes, and says when there are none", () => {
    const { rerender } = render(<Athlete {...novato} params={{ ver: "personalizadas" }} />);
    expect(screen.queryByRole("region", { name: "Clases de grupo" })).toBeNull();
    expect(screen.getByRole("region", { name: "Clases personalizadas" })).toBeInTheDocument();
    rerender(<Athlete groups={[novice]} params={{ ver: "personalizadas" }} />);
    expect(screen.getByText(NOTHING_BOOKED)).toBeInTheDocument();
  });

  it("leads each class to its detail, and back to the same place", () => {
    render(<Athlete {...novato} params={{ vista: "semana", semana: "2027-01-06", dia: "1" }} />);
    const day = within(screen.getByRole("region", { name: "Clases del lunes" }));
    expect(day.getByRole("link")).toHaveTextContent("15:30 a 17:30Nivel 1 novato · Gimnasia artística");
    expect(day.getByRole("link")).toHaveAttribute(
      "href",
      "/deportista/clases/grupales/g1_2027-01-04_1530?vista=semana&semana=2027-01-04&dia=1",
    );
  });

  it("puts group and personalized classes in the same week", () => {
    render(<Athlete {...novato} params={{ vista: "semana", dia: "6" }} />);
    const week = within(screen.getByRole("region", { name: "Semana" }));
    expect(week.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "15:30 a 17:30Nivel 1 novato",
      "15:30 a 17:30Nivel 1 novato",
      "09:00 a 10:00PersonalizadaCon Laura Pérez",
    ]);
    expect(within(screen.getByRole("region", { name: "Clases del sábado" })).getByRole("link")).toHaveAttribute(
      "href",
      "/deportista/clases/personalizadas/p1",
    );
  });

  it("says when a day has no classes", () => {
    render(<Athlete {...novato} params={{ vista: "semana", dia: "7" }} />);
    expect(screen.getByText(NO_CLASSES_DAY)).toBeInTheDocument();
  });
});

describe("GroupClassDetail ('Deportista · … · clase detalle')", () => {
  const usual = { group: novice, date: "2027-01-04", startsAt: "15:30", endsAt: "17:30", state: "usual", reason: null, change: null } as const;
  const props = { coachName: "Laura Pérez", today: "2026-12-30", backHref: "/deportista/clases?vista=semana" };

  it("says what, when and with whom, without rooms", () => {
    render(<GroupClassDetail entry={usual} {...props} />);
    expect(screen.getByRole("heading", { name: "Nivel 1 novato" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Día y horaLunes 4 de enero · 15:30 a 17:30",
      "EntrenadorLaura Pérez",
    ]);
    expect(screen.getByText(ARRIVE_EARLY)).toBeInTheDocument();
    expect(screen.queryByText(/Sala/)).toBeNull();
    expect(screen.getByRole("link", { name: "Volver a mis clases" })).toHaveAttribute("href", props.backHref);
  });

  it("says why it was cancelled and what comes instead, and does not ask her to arrive early", () => {
    const entry = { ...usual, date: "2027-01-01", state: "cancelled", reason: "Año Nuevo", change: cancelledClass } as const;
    render(<GroupClassDetail entry={entry} {...props} />);
    const card = screen.getByRole("region", { name: "Nivel 1 novato" });
    expect(card).toHaveTextContent("Cancelada");
    expect(card).toHaveTextContent("Por qué se cancelóAño Nuevo");
    expect(card).toHaveTextContent("ReposiciónSe repone el sábado 9 de enero · 10:00 a 12:00");
    expect(screen.queryByText(ARRIVE_EARLY)).toBeNull();
  });
});

describe("CoachHours (ADR-0038)", () => {
  const closure: HoursException = {
    id: "e1", kind: "closed", fromDate: "2027-01-01", toDate: "2027-01-01", startsAt: null, endsAt: null, reason: "Año Nuevo",
  };
  const mine: HoursException = { ...closure, id: "e2", fromDate: "2027-01-16", toDate: "2027-01-16", startsAt: "08:00", endsAt: "10:00", reason: "Cita" };
  const hours = [
    { weekday: 6 as const, startsAt: "08:00", endsAt: "12:00" },
    { weekday: 6 as const, startsAt: "14:00", endsAt: "18:00" },
  ];

  it("shows her usual week, her dates and the ones of the academy, and changes nothing", () => {
    render(<CoachHours week={{ source: "own", hours }} exceptions={[mine]} academy={[closure]} />);
    const week = within(screen.getByRole("region", { name: "Semana habitual" })).getAllByRole("listitem");
    expect(week).toHaveLength(7);
    expect(week[0]).toHaveTextContent("LunesNo das clases");
    expect(week[5]).toHaveTextContent("Sábado08:00 a 12:0014:00 a 18:00");
    expect(screen.getByRole("region", { name: "Fechas especiales" })).toHaveTextContent("Sábado 16 de eneroNo das clases · 08:00 a 10:00 · Cita");
    expect(screen.getByRole("region", { name: "Fechas de la academia" })).toHaveTextContent("Viernes 1 de eneroLa academia cierra · Todo el día · Año Nuevo");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says that she has the hours of the academy, or that she takes none", () => {
    const { rerender } = render(<CoachHours week={{ source: "academy", hours }} exceptions={[]} academy={[]} />);
    expect(screen.getByText(COACH_HOURS_SUBTITLE.academy)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Semana habitual" })).toBeInTheDocument();
    rerender(<CoachHours week={{ source: "none", hours: [] }} exceptions={[]} academy={[closure]} />);
    expect(screen.getByRole("heading", { name: NO_HOURS_TITLE })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Semana habitual" })).toBeNull();
  });
});

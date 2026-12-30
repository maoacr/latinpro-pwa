import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ScheduleGroup } from "@/lib/groups/groups";
import type { GroupClassChange } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";

import { AthleteClasses } from "./athlete-classes";
import { CoachAgenda } from "./coach-agenda";
import { CHANGES_TITLE } from "./class-changes";
import { EMPTY_DAY } from "./day-blocks";
import { EMPTY_TITLE } from "./empty-classes";

const novice: ScheduleGroup = {
  id: "g1",
  name: "Nivel 1 novato",
  disciplineId: "d",
  discipline: "Gimnasia artística",
  hasLevels: true,
  modality: "competitive",
  level: 1,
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
  modality: "recreational",
  level: null,
  slots: [{ weekday: 1, startsAt: "15:30", endsAt: "17:30" }],
  athletes: 14,
};

const none = { personalized: [], changes: [] };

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
};

describe("CoachAgenda ('Entrenador · … · agenda')", () => {
  // Wednesday, December 30, 2026.
  const today = "2026-12-30";

  it("shows the levels she leads at once in one card, without her name", () => {
    render(<CoachAgenda {...none} groups={[cheer, novice]} day={1} today={today} />);
    const block = within(screen.getByRole("region", { name: "Clases de 15:30 a 17:30" }));
    expect(block.getByText("2 grupos · 22 deportistas")).toBeInTheDocument();
    expect(block.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Nivel 1 novatoNivel 1 · 8 deportistasPasar asistencia",
      "Porras14 deportistasPasar asistencia",
    ]);
    expect(screen.queryByText("Laura Pérez")).toBeNull();
    expect(screen.queryByRole("link", { name: /Editar/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Martes" })).toHaveAttribute("href", "/entrenador/agenda?dia=2");
  });

  it("leads each class of this week up to today to its attendance, and not the coming ones", () => {
    const { rerender } = render(<CoachAgenda {...none} groups={[novice]} day={1} today={today} />);
    const link = () => screen.queryByRole("link", { name: "Pasar asistencia de Nivel 1 novato" });
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-28_1530");
    rerender(<CoachAgenda {...none} groups={[novice]} day={3} today={today} />);
    expect(link()).toHaveAttribute("href", "/entrenador/asistencia?clase=g1_2026-12-30_1530");
    rerender(<CoachAgenda {...none} groups={[novice]} day={3} today="2026-12-29" />);
    expect(link()).toBeNull();
  });

  it("shows the empty state without groups", () => {
    render(<CoachAgenda {...none} groups={[]} day={1} today={today} />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });
});

describe("personalized classes and changes in the coach's agenda (ADR-0038)", () => {
  const today = "2026-12-30";
  const next = { ...booked, id: "p2", date: "2027-01-16" };

  it("puts the ones of the day under its groups and the following ones apart", () => {
    render(<CoachAgenda groups={[novice]} changes={[]} personalized={[booked, next]} day={6} today={today} />);
    const day = within(screen.getByRole("region", { name: "Clases personalizadas" }));
    expect(day.getByRole("link")).toHaveAttribute("href", "/entrenador/agenda/personalizadas/p1");
    expect(day.getByRole("link")).toHaveTextContent("Sofía RamírezSábado 2 de enero · 09:00 a 10:00Agendada");
    const following = within(screen.getByRole("region", { name: "Próximas personalizadas" }));
    expect(following.getAllByRole("link")).toHaveLength(1);
  });

  it("does not call empty a day that only has personalized classes", () => {
    const { rerender } = render(
      <CoachAgenda groups={[novice]} changes={[]} personalized={[booked]} day={6} today={today} />,
    );
    expect(screen.queryByText(EMPTY_DAY)).toBeNull();
    rerender(<CoachAgenda groups={[novice]} changes={[]} personalized={[booked]} day={7} today={today} />);
    expect(screen.getByText(EMPTY_DAY)).toBeInTheDocument();
  });

  it("shows them to a coach without groups, and says what changed", () => {
    render(<CoachAgenda groups={[]} changes={[cancelledClass]} personalized={[next]} day={3} today={today} />);
    expect(screen.queryByRole("heading", { name: EMPTY_TITLE })).toBeNull();
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent(
      "Viernes 1 de enero · 15:30 a 17:30Nivel 1 novato · Año NuevoSe repone el sábado 9 de enero · 10:00 a 12:00",
    );
  });
});

describe("AthleteClasses ('Deportista · … · mis clases')", () => {
  it("lists her classes in week order with the day, the hours and the group", () => {
    render(<AthleteClasses {...none} groups={[novice]} toBook={0} today="2026-12-30" />);
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Lunes · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
      "Miércoles · 15:30 a 17:30Nivel 1 novato · Gimnasia artística",
    ]);
  });

  it("names Porras once", () => {
    render(<AthleteClasses {...none} groups={[cheer]} toBook={0} today="2026-12-30" />);
    expect(screen.getByRole("listitem")).toHaveTextContent("Lunes · 15:30 a 17:30Porras");
  });

  it("shows the designed empty state while she has no group", () => {
    render(<AthleteClasses {...none} groups={[]} toBook={0} today="2026-12-30" />);
    expect(screen.getByRole("heading", { name: EMPTY_TITLE })).toBeInTheDocument();
  });

  it("marks the class cancelled this week and says when it is made up", () => {
    const friday = { ...novice, slots: [{ weekday: 5 as const, startsAt: "15:30", endsAt: "17:30" }] };
    render(<AthleteClasses groups={[friday]} changes={[cancelledClass]} personalized={[]} toBook={0} today="2026-12-30" />);
    expect(within(screen.getByRole("region", { name: "Clases" })).getByRole("listitem")).toHaveTextContent("Cancelada");
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent("Se repone el sábado 9 de enero");
  });

  it("lists her personalized classes, and offers to book the ones she has left", () => {
    render(<AthleteClasses groups={[novice]} changes={[]} personalized={[booked]} toBook={2} today="2026-12-30" />);
    const section = within(screen.getByRole("region", { name: "Clases personalizadas" }));
    expect(section.getByRole("link")).toHaveTextContent("Sábado 2 de enero · 09:00 a 10:00Con Laura Pérez");
    expect(screen.getByRole("link", { name: "Agendar clase" })).toHaveAttribute(
      "href",
      "/deportista/clases/personalizadas/agendar",
    );
  });

  it("tells her when the academy cancelled one, with the reason", () => {
    const cancelled = { ...booked, status: "cancelled" as const, cancelReason: "La entrenadora está enferma" };
    render(<AthleteClasses groups={[]} changes={[]} personalized={[cancelled]} toBook={0} today="2026-12-30" />);
    expect(screen.getByRole("region", { name: CHANGES_TITLE })).toHaveTextContent("La entrenadora está enferma");
  });
});

import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { MATEO, SOFIA, TODAY, USER, athlete, makeClass, renderWithSync } from "@/components/attendance/testing";
import { classKey } from "@/lib/attendance/classes";
import { newMark } from "@/lib/attendance/marks";
import { createMemoryQueue } from "@/lib/attendance/queue";
import { SyncError } from "@/lib/attendance/sync";
import { CHANGES_TITLE } from "@/components/schedule/class-changes";
import type { PersonalizedClass } from "@/lib/personalized/classes";

import { CoachHome, NO_CLASSES_TODAY } from "./coach-home";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const PORRAS = "55555555-5555-4555-8555-555555555555";
const done = [athlete(SOFIA, "Sofía Ramírez", { status: "present" }), athlete(MATEO, "Mateo Gómez", { status: "absent" })];
const early = makeClass({ athletes: done });
const late = makeClass({
  groupId: PORRAS,
  groupName: "Porras",
  discipline: "Porras",
  hasLevels: false,
  levels: [],
  recreational: true,
  startsAt: "18:00",
  endsAt: "20:00",
});

describe("coach home", () => {
  it("shows the classes of today with their state, each one leading to its attendance", async () => {
    await renderWithSync(<CoachHome firstName="Laura" classes={[late, early]} today={TODAY} />);
    expect(screen.getByText("Hola, Laura")).toBeInTheDocument();
    expect(screen.getByText("Gimnasia artística · Porras")).toBeInTheDocument();

    const first = within(screen.getByRole("region", { name: "Clases de 16:00 a 18:00" })).getByRole("link");
    expect(first).toHaveTextContent("Nivel 2 tarde");
    expect(first).toHaveTextContent("Nivel 2 · 2 deportistas");
    expect(first).toHaveTextContent("Registrada");
    expect(first).toHaveAttribute("href", `/entrenador/asistencia?clase=${classKey(early)}`);

    const second = within(screen.getByRole("region", { name: "Clases de 18:00 a 20:00" })).getByRole("link");
    expect(second).toHaveTextContent("Pendiente");
    expect(screen.getByRole("link", { name: "Ver agenda" })).toHaveAttribute("href", "/entrenador/agenda");
  });

  it("opens the first class still to be marked, or the list once all are", async () => {
    const view = await renderWithSync(<CoachHome firstName="Laura" classes={[early, late]} today={TODAY} />);
    expect(screen.getByRole("link", { name: "Pasar asistencia" })).toHaveAttribute(
      "href",
      `/entrenador/asistencia?clase=${classKey(late)}`,
    );
    view.unmount();
    await renderWithSync(<CoachHome firstName="Laura" classes={[early]} today={TODAY} />);
    expect(screen.getByRole("link", { name: "Pasar asistencia" })).toHaveAttribute("href", "/entrenador/asistencia");
  });

  it("shows marks still waiting on the device", async () => {
    const queue = createMemoryQueue();
    await queue.put([newMark(late, { userId: USER, athleteId: SOFIA, status: "present" })]);
    const send = async () => {
      throw new SyncError("network");
    };
    await renderWithSync(<CoachHome firstName="Laura" classes={[late]} today={TODAY} />, { queue, send });
    expect(screen.getByText("Pendiente de sincronizar")).toBeInTheDocument();
  });

  it("shows the designed empty state on a day without classes", async () => {
    await renderWithSync(<CoachHome firstName="Laura" classes={[]} today={TODAY} />);
    expect(screen.getByRole("heading", { name: NO_CLASSES_TODAY })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says also on that day which personalized class was cancelled (ADR-0038)", async () => {
    const cancelled: PersonalizedClass = {
      id: "p1",
      athleteId: SOFIA,
      athleteName: "Sofía Ramírez",
      coachId: "c1",
      coachName: "Laura Pérez",
      date: TODAY,
      startsAt: "09:00",
      endsAt: "10:00",
      status: "cancelled",
      attendance: null,
      movedFrom: null,
      cancelReason: null,
      cancelledByAthlete: true,
      canChange: false,
      noticeHours: 24,
    };
    await renderWithSync(<CoachHome firstName="Laura" classes={[]} cancelled={[cancelled]} today={TODAY} />);
    const changes = within(screen.getByRole("region", { name: CHANGES_TITLE }));
    expect(changes.getByRole("link")).toHaveTextContent("Clase personalizada con Sofía RamírezLa canceló la deportista.");
  });
});

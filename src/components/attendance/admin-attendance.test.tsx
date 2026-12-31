import { screen, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ADMIN_ATTENDANCE_PATH, type AthleteMonth, type LogEntry } from "@/lib/attendance/classes";

import { AdminAttendance, NO_CLASSES } from "./admin-attendance";
import { AthleteAttendance, NO_CLASSES_THIS_MONTH } from "./athlete-attendance";
import { CORRECT_NOTE, CORRECT_TOAST } from "./correct-attendance";
import { GROUP, MATEO, SOFIA, TODAY, USER, athlete, goTo, makeClass, makeServer, press, renderWithSync } from "./testing";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const recorded = makeClass({
  athletes: [
    athlete(SOFIA, "Sofía Ramírez", { status: "present", markedBy: "Laura Pérez", markedAt: "2026-12-30T21:00:00Z" }),
    athlete(MATEO, "Mateo Gómez", { status: "absent", markedBy: "Laura Pérez", markedAt: "2026-12-30T21:00:00Z" }),
  ],
});
const pending = makeClass({ groupId: MATEO, groupName: "Porras", startsAt: "19:00", endsAt: "20:00", coachName: "Diego Castro" });
const yesterday = makeClass({ date: "2026-12-29", groupName: "Prenivel" });
const lastWeek = makeClass({ date: "2026-12-25", groupName: "Viernes" });
const log: LogEntry[] = [
  { id: 2, athleteName: "Mateo Gómez", from: "present", to: "absent", markedAt: "2026-12-30T21:05:00Z", markedBy: "Ada Admin" },
  { id: 1, athleteName: "Mateo Gómez", from: null, to: "present", markedAt: "2026-12-30T21:00:00Z", markedBy: "Laura Pérez" },
];

const board = { classes: [lastWeek, yesterday, recorded, pending], today: TODAY, userId: USER };
const rows = () => within(screen.getByRole("region", { name: "Clases" })).getAllByRole("listitem").map((entry) => entry.textContent);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T21:30:00Z"), toFake: ["Date"] });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ entries: log })));
  vi.clearAllMocks();
  goTo(ADMIN_ATTENDANCE_PATH);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AdminAttendance ('Admin · … · asistencia')", () => {
  it("shows how many came to each class and who has not recorded theirs", async () => {
    await renderWithSync(<AdminAttendance {...board} />);
    expect(screen.getByText("Asisten 1")).toBeInTheDocument();
    expect(screen.getByText("No asisten 1")).toBeInTheDocument();
    expect(rows()).toEqual([
      "Nivel 2 tarde · 16:0050 %Hoy · 1 de 2 asisten",
      "Porras · 19:00PendienteHoy · Registro pendiente de Diego Castro",
    ]);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  });

  it("filters by yesterday and by this week, newest day first", async () => {
    await renderWithSync(<AdminAttendance {...board} />);
    await press("Ayer");
    expect(rows()).toEqual(["Prenivel · 16:00PendienteAyer · Registro pendiente de Laura Pérez"]);
    await press("Esta semana");
    expect(rows().map((text) => text?.split(" · ")[0])).toEqual(["Nivel 2 tarde", "Porras", "Prenivel"]);
  });

  it("says when there are no classes", async () => {
    await renderWithSync(<AdminAttendance {...board} classes={[]} />);
    expect(screen.getByText(NO_CLASSES.today)).toBeInTheDocument();
  });

  it("corrects an athlete of a recorded class and shows who changed what", async () => {
    goTo(`${ADMIN_ATTENDANCE_PATH}?clase=${GROUP}_${TODAY}_1600`);
    const server = makeServer();
    await renderWithSync(<AdminAttendance {...board} />, { send: server.send });
    const changes = within(screen.getByRole("region", { name: "Registro de cambios" }));
    expect(changes.getAllByRole("listitem").map((entry) => entry.textContent)).toEqual([
      "Mateo Gómez · De Presente a AusenteAda Admin · 30 de dic, 16:05",
      "Mateo Gómez · PresenteLaura Pérez · 30 de dic, 16:00",
    ]);

    await press("Corregir asistencia de Mateo Gómez, miércoles 30 de diciembre");
    const dialog = within(screen.getByRole("alertdialog", { name: "Corregir asistencia · Mateo Gómez" }));
    expect(dialog.getByText(CORRECT_NOTE)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Ausente" })).toHaveAttribute("aria-pressed", "true");
    await press("Presente");
    await press("Guardar cambio");
    expect(server.marks().map(({ athleteId, status }) => [athleteId, status])).toEqual([[MATEO, "present"]]);
    expect(toast.success).toHaveBeenCalledWith(CORRECT_TOAST.saved);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByText("Asisten 2 de 2")).toBeInTheDocument();
  });

  it("changes nothing when the value is the same", async () => {
    goTo(`${ADMIN_ATTENDANCE_PATH}?clase=${GROUP}_${TODAY}_1600`);
    const server = makeServer();
    await renderWithSync(<AdminAttendance {...board} />, { send: server.send });
    await press(/^Corregir asistencia de Mateo/);
    await press("Guardar cambio");
    expect(server.requests).toEqual([]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("marks a class nobody recorded with the coach's list", async () => {
    goTo(`${ADMIN_ATTENDANCE_PATH}?clase=${MATEO}_${TODAY}_1900`);
    const server = makeServer();
    await renderWithSync(<AdminAttendance {...board} />, { send: server.send });
    await press("Marcar todas presentes");
    await press("Guardar asistencia");
    expect(server.marks()).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: /^Corregir/ })).toHaveLength(2);
  });
});

describe("AthleteAttendance ('deportista ficha asistencia')", () => {
  const day = (date: string, change: Partial<AthleteMonth["classes"][number]> = {}) => ({
    groupId: GROUP,
    groupName: "Nivel 2 tarde",
    date,
    startsAt: "16:00",
    status: null,
    markedAt: null,
    markedBy: null,
    ...change,
  });
  const month: AthleteMonth = {
    paidClasses: 8,
    classes: [
      day("2026-12-30"),
      day("2026-12-28", { status: "absent" }),
      day("2026-12-23", { status: "present" }),
      day("2026-12-21", { status: "present", groupId: null, groupName: "Grupo borrado" }),
    ],
  };
  const sofia = { id: SOFIA, name: "Sofía Ramírez" };

  it("counts only the marked classes, and the ones she came to of the ones she pays", async () => {
    await renderWithSync(<AthleteAttendance month={month} athlete={sofia} userId={USER} />);
    expect(screen.getByText("Asistencias del mes").nextSibling).toHaveTextContent("67 %");
    expect(screen.getByText("Clases tomadas").nextSibling).toHaveTextContent("2 de 8");
    expect(within(screen.getByRole("region", { name: "Clases del mes" })).getAllByRole("listitem").map((entry) => entry.textContent)).toEqual([
      "Nivel 2 tardeMiércoles 30 de diciembre · 16:00PendienteMarcar",
      "Nivel 2 tardeLunes 28 de diciembre · 16:00No asistióCorregir",
      "Nivel 2 tardeMiércoles 23 de diciembre · 16:00AsistióCorregir",
      "Grupo borradoLunes 21 de diciembre · 16:00Asistió",
    ]);
  });

  it("corrects a class from her profile", async () => {
    const server = makeServer();
    await renderWithSync(<AthleteAttendance month={{ ...month, paidClasses: null }} athlete={sofia} userId={USER} />, {
      send: server.send,
    });
    expect(screen.getByText("Clases tomadas").nextSibling).toHaveTextContent(/^2$/);
    await press(/^Corregir asistencia de Sofía Ramírez, lunes 28/);
    await press("Presente");
    await press("Guardar cambio");
    expect(server.marks()[0]).toMatchObject({ athleteId: SOFIA, date: "2026-12-28", startsAt: "16:00", status: "present" });
    expect(screen.getByText("Asistencias del mes").nextSibling).toHaveTextContent("100 %");
  });

  it("her coach only reads it, without the classes she pays (ADR-0036)", async () => {
    await renderWithSync(<AthleteAttendance month={{ ...month, paidClasses: null }} athlete={sofia} userId={null} />);
    expect(screen.getByText("Clases tomadas").nextSibling).toHaveTextContent(/^2$/);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says when she has no classes yet", async () => {
    await renderWithSync(<AthleteAttendance month={{ paidClasses: null, classes: [] }} athlete={sofia} userId={USER} />);
    expect(screen.getByText(NO_CLASSES_THIS_MONTH)).toBeInTheDocument();
  });
});

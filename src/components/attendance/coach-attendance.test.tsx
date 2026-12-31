import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LEAVE_TITLE } from "@/components/leave-guard";
import { COACH_ATTENDANCE_PATH } from "@/lib/attendance/classes";
import { newMark } from "@/lib/attendance/marks";
import { createMemoryQueue } from "@/lib/attendance/queue";
import { SyncError } from "@/lib/attendance/sync";

import { EMPTY_GROUP_TITLE, NOT_MARKABLE, SAVE_TOAST } from "./attendance-roll";
import { CLASS_NOT_FOUND, CoachAttendance } from "./coach-attendance";
import { leaveText } from "./labels";
import { CONFLICT_TITLE, ERROR_TITLE, OFFLINE_TEXT, SESSION_TITLE } from "./sync-status";
import { MATEO, SOFIA, TODAY, USER, athlete, goTo, makeClass, makeServer, press, renderWithSync, settle } from "./testing";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  // pushState changes the address without an event: the mock tells React like Next does.
  const listeners = new Set<() => void>();
  const push = window.history.pushState.bind(window.history);
  window.history.pushState = (...args) => {
    push(...args);
    listeners.forEach((listener) => listener());
  };
  return {
    useRouter: () => router,
    useSearchParams: () => {
      const search = useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => window.location.search,
        () => "",
      );
      return new URLSearchParams(search);
    },
  };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

const item = makeClass();
const KEY = `${item.groupId}_${TODAY}_1600`;
const board = { classes: [item], today: TODAY, userId: USER, coachDays: 7 };

const row = (name: string) => screen.getByText(name).closest("li")!;
const mark = (name: string, choice: "Asiste" | "No asiste") =>
  act(async () => void fireEvent.click(within(screen.getByRole("group", { name: `Asistencia de ${name}` })).getByRole("button", { name: choice })));
const isPressed = (name: string, choice: "Asiste" | "No asiste") =>
  within(screen.getByRole("group", { name: `Asistencia de ${name}` })).getByRole("button", { name: choice }).getAttribute("aria-pressed") === "true";
const openClass = () => goTo(`${COACH_ATTENDANCE_PATH}?clase=${KEY}`);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T21:30:00Z"), toFake: ["Date"] });
  vi.stubGlobal("scrollTo", vi.fn());
  vi.clearAllMocks();
  goTo(COACH_ATTENDANCE_PATH);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("list of classes", () => {
  it("opens on today, with what is pending and what is recorded", async () => {
    const recorded = makeClass({
      groupId: MATEO,
      groupName: "Porras",
      discipline: "Porras",
      hasLevels: false,
      levels: [],
      recreational: true,
      athletes: [athlete(SOFIA, "Sofía Ramírez", { status: "present" })],
    });
    await renderWithSync(<CoachAttendance {...board} classes={[item, recorded]} />);
    const block = within(screen.getByRole("region", { name: "Clases de 16:00 a 18:00" }));
    expect(block.getAllByRole("listitem").map((entry) => entry.textContent)).toEqual([
      "Nivel 2 tardeNivel 2 · 2 deportistasPendiente",
      "Porras1 deportistaRegistrada",
    ]);
  });

  it("goes back to the past days she can still mark, and not further", async () => {
    const past = makeClass({ date: "2026-12-28", groupName: "Lunes" });
    const old = makeClass({ date: "2026-12-20", groupName: "Antigua" });
    const next = makeClass({ date: "2026-12-31", groupName: "Mañana" });
    await renderWithSync(<CoachAttendance {...board} classes={[item, past, old, next]} />);
    const days = within(screen.getByRole("group", { name: "Día" })).getAllByRole("button");
    expect(days.map((day) => day.textContent)).toEqual(["Hoy", "Lun 28"]);
    await press("Lunes 28 de diciembre");
    expect(screen.getByText("Lunes")).toBeInTheDocument();
    expect(screen.queryByText("Nivel 2 tarde")).toBeNull();
  });

  it("a page kept from yesterday shows the classes of today", async () => {
    await renderWithSync(<CoachAttendance {...board} today="2026-12-29" />);
    expect(screen.getByRole("button", { name: "Miércoles 30 de diciembre" })).toHaveTextContent("Hoy");
    expect(screen.getByText("Nivel 2 tarde")).toBeInTheDocument();
  });

  it("says when the address names a class that is not hers", async () => {
    goTo(`${COACH_ATTENDANCE_PATH}?clase=otra`);
    await renderWithSync(<CoachAttendance {...board} />);
    expect(screen.getByText(CLASS_NOT_FOUND)).toBeInTheDocument();
  });
});

describe("marking a class", () => {
  it("opens a class, marks everybody present, corrects one and saves", async () => {
    const server = makeServer();
    await renderWithSync(<CoachAttendance {...board} />, { send: server.send });
    // jsdom does not navigate: the test follows the link by hand.
    const href = screen.getByRole("link", { name: /Nivel 2 tarde/ }).getAttribute("href")!;
    expect(href).toBe(`${COACH_ATTENDANCE_PATH}?clase=${KEY}`);
    act(() => window.history.pushState(null, "", href));
    expect(screen.getByRole("heading", { name: "Nivel 2 tarde · 16:00" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Guardar asistencia" })).toBeDisabled();

    await press("Marcar todas presentes");
    expect(screen.getByText("Asisten 2 de 2")).toBeInTheDocument();
    await mark("Mateo Gómez", "No asiste");
    expect(screen.getByText("Asisten 1 de 2")).toBeInTheDocument();
    expect(server.requests).toEqual([]);

    await press("Guardar asistencia");
    expect(server.marks().map(({ athleteId, status, userId, date }) => [athleteId, status, userId, date])).toEqual([
      [SOFIA, "present", USER, TODAY],
      [MATEO, "absent", USER, TODAY],
    ]);
    expect(toast.success).toHaveBeenCalledWith(SAVE_TOAST.saved);
    expect(router.refresh).toHaveBeenCalled();
    // The answer shows before the page is loaded again.
    expect(within(row("Mateo Gómez")).getByText("Marcó Laura Pérez")).toBeInTheDocument();
    expect(isPressed("Mateo Gómez", "No asiste")).toBe(true);
    await press(/Volver a las clases/);
    expect(screen.getByText("Registrada")).toBeInTheDocument();
  });

  it("sends only what changed", async () => {
    openClass();
    const server = makeServer();
    const classes = [makeClass({ athletes: [athlete(SOFIA, "Sofía Ramírez", { status: "present" }), athlete(MATEO, "Mateo Gómez")] })];
    await renderWithSync(<CoachAttendance {...board} classes={classes} />, { send: server.send });
    await press("Marcar todas presentes");
    await mark("Sofía Ramírez", "No asiste");
    await mark("Sofía Ramírez", "Asiste");
    await press("Guardar asistencia");
    expect(server.marks().map(({ athleteId }) => athleteId)).toEqual([MATEO]);
  });

  it.each([
    ["future", "2026-12-31"],
    ["closed", "2026-12-20"],
  ] as const)("a %s class is only for reading", async (window, date) => {
    goTo(`${COACH_ATTENDANCE_PATH}?clase=${item.groupId}_${date}_1600`);
    await renderWithSync(<CoachAttendance {...board} classes={[makeClass({ date })]} />);
    expect(screen.getByText(NOT_MARKABLE[window])).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Guardar asistencia" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "Asiste" })[0]).toBeDisabled();
  });

  it("shows the designed empty state of a group without athletes", async () => {
    openClass();
    await renderWithSync(<CoachAttendance {...board} classes={[makeClass({ athletes: [] })]} />);
    expect(screen.getByRole("heading", { name: EMPTY_GROUP_TITLE })).toBeInTheDocument();
  });
});

describe("leaving without saving", () => {
  it("asks first, and keeps the marks on 'Seguir editando'", async () => {
    openClass();
    await renderWithSync(<CoachAttendance {...board} />);
    await mark("Sofía Ramírez", "Asiste");
    await press(/Volver a las clases/);
    const dialog = screen.getByRole("alertdialog", { name: LEAVE_TITLE });
    expect(dialog).toHaveTextContent(leaveText(1));
    await press("Seguir editando");
    expect(isPressed("Sofía Ramírez", "Asiste")).toBe(true);
    await press(/Volver a las clases/);
    await press("Salir sin guardar");
    expect(window.location.search).toBe("");
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
  });

  it("also asks on any link of the app, and follows it after confirming", async () => {
    openClass();
    await renderWithSync(
      <>
        <a href="/entrenador/agenda">Agenda</a>
        <CoachAttendance {...board} />
      </>,
    );
    await mark("Sofía Ramírez", "Asiste");
    await press("Agenda", "link");
    await press("Salir sin guardar");
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/\/entrenador\/agenda$/));
  });

  it("does not ask with nothing to lose", async () => {
    openClass();
    await renderWithSync(<CoachAttendance {...board} />);
    await press(/Volver a las clases/);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(window.location.search).toBe("");
  });
});

describe("without signal (ADR-0027)", () => {
  it("keeps the marks on the device and sends them when it comes back", async () => {
    openClass();
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const server = makeServer();
    let hasSignal = false;
    const send: typeof server.send = async (request) => {
      if (!hasSignal) throw new SyncError("network");
      return server.send(request);
    };
    const { queue } = await renderWithSync(<CoachAttendance {...board} />, { send });
    expect(screen.getByText(OFFLINE_TEXT)).toBeInTheDocument();
    await press("Marcar todas presentes");
    await press("Guardar asistencia");
    expect(toast.success).toHaveBeenCalledWith(SAVE_TOAST.queued);
    expect(screen.getByText("2 registros pendientes de sincronizar")).toBeInTheDocument();
    expect(within(row("Sofía Ramírez")).getByText("Pendiente de sincronizar")).toBeInTheDocument();
    expect(await queue.all()).toHaveLength(2);

    hasSignal = true;
    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(async () => expect(await queue.all()).toEqual([]));
    await settle();
    expect(server.marks()).toHaveLength(2);
    expect(screen.queryByText(OFFLINE_TEXT)).toBeNull();
    expect(screen.queryByText(/pendientes? de sincronizar/i)).toBeNull();
  });

  it("sends what an earlier visit left on the device, from any screen of the area", async () => {
    const queue = createMemoryQueue();
    await queue.put([newMark(item, { userId: USER, athleteId: SOFIA, status: "present" })]);
    const server = makeServer();
    await renderWithSync(<p>Agenda</p>, { queue, send: server.send });
    expect(server.marks()).toHaveLength(1);
    expect(await queue.all()).toEqual([]);
  });
});

describe("what needs a decision", () => {
  it("shows the final value and who changed it", async () => {
    openClass();
    const { send } = makeServer(({ id }) => ({
      id,
      outcome: "superseded",
      final: { status: "absent", markedAt: "2026-12-30T21:29:00Z", markedBy: "Diego Castro" },
    }));
    await renderWithSync(<CoachAttendance {...board} />, { send });
    await mark("Mateo Gómez", "Asiste");
    await press("Guardar asistencia");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(CONFLICT_TITLE);
    expect(alert).toHaveTextContent('Mateo Gómez figura como "Ausente" por Diego Castro. Se muestra el valor final.');
    expect(isPressed("Mateo Gómez", "No asiste")).toBe(true);
    expect(toast.success).not.toHaveBeenCalled();
    await press("Aceptar el valor final");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("is not a conflict when both marked the same", async () => {
    openClass();
    const { send } = makeServer(({ id }) => ({
      id,
      outcome: "superseded",
      final: { status: "present", markedAt: "2026-12-30T21:29:00Z", markedBy: "Diego Castro" },
    }));
    await renderWithSync(<CoachAttendance {...board} />, { send });
    await mark("Mateo Gómez", "Asiste");
    await press("Guardar asistencia");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(toast.success).toHaveBeenCalledWith(SAVE_TOAST.saved);
  });

  it("explains a mark the server did not take", async () => {
    openClass();
    const { send } = makeServer(({ id }) => ({ id, outcome: "rejected", reason: "not_in_group" }));
    await renderWithSync(<CoachAttendance {...board} />, { send });
    await mark("Mateo Gómez", "Asiste");
    await press("Guardar asistencia");
    expect(screen.getByRole("alert")).toHaveTextContent("Mateo Gómez no estaba en este grupo ese día.");
    expect(isPressed("Mateo Gómez", "Asiste")).toBe(false);
  });

  it("keeps the marks after an error of the server and tries again", async () => {
    openClass();
    const server = makeServer();
    let fails = true;
    const send: typeof server.send = async (request) => {
      if (fails) throw new SyncError("server");
      return server.send(request);
    };
    await renderWithSync(<CoachAttendance {...board} />, { send });
    await mark("Mateo Gómez", "Asiste");
    await press("Guardar asistencia");
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TITLE);
    expect(isPressed("Mateo Gómez", "Asiste")).toBe(true);
    fails = false;
    await press("Reintentar");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(server.marks()).toHaveLength(1);
  });

  it("asks to sign in again when the session ended", async () => {
    openClass();
    await renderWithSync(<CoachAttendance {...board} />, { send: async () => Promise.reject(new SyncError("session")) });
    await mark("Mateo Gómez", "Asiste");
    await press("Guardar asistencia");
    expect(screen.getByRole("alert")).toHaveTextContent(SESSION_TITLE);
    expect(screen.getByRole("link", { name: "Ingresar" })).toHaveAttribute("href", "/login");
  });
});

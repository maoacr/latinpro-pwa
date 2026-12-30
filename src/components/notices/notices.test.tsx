import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DeviceState, TurnOnResult } from "@/lib/notices/device";

import { DeviceCard } from "./device-card";
import { NoticeBell } from "./notice-bell";
import { MARK_ALL, NoticeList, type NoticeRow } from "./notice-list";
import { TurnOnNote } from "./turn-on-note";

const { device, toast } = vi.hoisted(() => {
  let state: DeviceState = "off";
  const listeners = new Set<() => void>();
  return {
    toast: { error: vi.fn(), success: vi.fn() },
    device: {
      getState: () => state,
      set(next: DeviceState) {
        state = next;
        listeners.forEach((listener) => listener());
      },
      subscribe(listener: () => void) {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
      turnOn: vi.fn(async (): Promise<TurnOnResult> => "on"),
      turnOff: vi.fn(async () => true),
    },
  };
});
vi.mock("@/lib/notices/device", async (original) => ({
  ...(await original<typeof import("@/lib/notices/device")>()),
  pushDevice: device,
}));
vi.mock("@/app/notificaciones/actions", () => ({ saveDeviceAction: vi.fn(), removeDeviceAction: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const pathname = vi.hoisted(() => ({ current: "/deportista" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

/** A press, with what it starts finished. */
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));

const row = (over: Partial<NoticeRow>): NoticeRow => ({
  id: "1",
  title: "Clase cancelada",
  detail: "Nivel 2 · Viernes 8 de enero, 16:00",
  href: "#inicio",
  createdAt: "2027-01-07T15:00:00Z",
  ago: "hace 10 min",
  unread: true,
  ...over,
});

beforeEach(() => {
  device.set("off");
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(cleanup);

describe("NoticeList", () => {
  const rows = [row({}), row({ id: "2", title: "Pago confirmado", unread: false })];

  it("marks only the unread ones and opens the screen of each", () => {
    render(<NoticeList notices={rows} markReadAction={vi.fn()} />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(within(first).getByText("Nueva")).toBeInTheDocument();
    expect(within(second).queryByText("Nueva")).toBeNull();
    expect(within(first).getByRole("link")).toHaveAttribute("href", "#inicio");
    expect(first).toHaveTextContent("hace 10 min");
  });

  it("marks all as read", async () => {
    const markRead = vi.fn(async () => ({ status: "saved" as const }));
    render(<NoticeList notices={rows} markReadAction={markRead} />);
    await click(screen.getByRole("button", { name: MARK_ALL }));
    expect(markRead).toHaveBeenCalledWith(null);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("says when it could not", async () => {
    render(<NoticeList notices={rows} markReadAction={async () => ({ status: "error" })} />);
    await click(screen.getByRole("button", { name: MARK_ALL }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(screen.getByText("Nueva")).toBeInTheDocument();
  });

  it("marks the one she opens, and does nothing with one already read", async () => {
    const markRead = vi.fn(async () => ({ status: "saved" as const }));
    render(<NoticeList notices={rows} markReadAction={markRead} />);
    await click(screen.getByRole("link", { name: /Pago confirmado/ }));
    await click(screen.getByRole("link", { name: /Clase cancelada/ }));
    expect(markRead.mock.calls).toEqual([[["1"]]]);
  });

  it("has nothing to mark when all are read or there are none", () => {
    const { rerender } = render(<NoticeList notices={[rows[1]]} markReadAction={vi.fn()} />);
    expect(screen.queryByRole("button", { name: MARK_ALL })).toBeNull();
    rerender(<NoticeList notices={[]} markReadAction={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "No tienes notificaciones" })).toBeInTheDocument();
  });
});

describe("NoticeBell", () => {
  it.each([
    [0, "Notificaciones", ""],
    [3, "Notificaciones, 3 sin leer", "3"],
    [12, "Notificaciones, 12 sin leer", "9+"],
  ])("with %i unread", (unread, name, badge) => {
    render(<NoticeBell href="/deportista/notificaciones" unread={unread} />);
    expect(screen.getByRole("link", { name })).toHaveTextContent(badge);
  });

  it("is the current page inside the center", () => {
    pathname.current = "/deportista/notificaciones";
    render(<NoticeBell href="/deportista/notificaciones" unread={0} />);
    expect(screen.getByRole("link")).toHaveAttribute("aria-current", "page");
    pathname.current = "/deportista";
  });
});

describe("DeviceCard", () => {
  const show = () => render(<DeviceCard role="athlete" userId="sofia" />);
  const theSwitch = () => screen.getByRole("switch", { name: "Notificaciones en este dispositivo" });

  it("turns the notices of this phone on and off", async () => {
    show();
    expect(theSwitch()).not.toBeChecked();
    expect(theSwitch()).toHaveAccessibleDescription("Activa las notificaciones para recibir avisos de tus clases y pagos.");
    await click(theSwitch());
    expect(device.turnOn).toHaveBeenCalledWith("sofia", expect.anything());
    expect(theSwitch()).toBeEnabled();
    act(() => device.set("on"));
    expect(theSwitch()).toBeChecked();
    await click(theSwitch());
    expect(device.turnOff).toHaveBeenCalled();
  });

  it("says when it could not, and nothing when she closes the question", async () => {
    show();
    device.turnOn.mockResolvedValueOnce("dismissed").mockResolvedValueOnce("error");
    await click(theSwitch());
    expect(toast.error).not.toHaveBeenCalled();
    await click(theSwitch());
    expect(toast.error).toHaveBeenCalledOnce();
  });

  it.each([
    ["install", "Ver cómo instalarla", "Toca el botón Compartir en la barra de Safari."],
    ["denied", "Ver cómo activarlas", "En Notificaciones, elige Permitir."],
  ] as const)("%s: explains the way", async (state, action, step) => {
    device.set(state);
    show();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText(step)).toBeNull();
    await click(screen.getByRole("button", { name: action }));
    expect(screen.getByText(step)).toBeVisible();
  });

  it("offers nothing it cannot do", () => {
    device.set("unavailable");
    const { container, unmount } = show();
    expect(container).toBeEmptyDOMElement();
    unmount();
    device.set("unsupported");
    show();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.getByText(/Este navegador no puede recibirlas/)).toBeInTheDocument();
  });
});

describe("TurnOnNote", () => {
  it.each(["on", "denied", "unsupported", "unavailable", "checking"] as const)("says nothing when it is %s", (state) => {
    device.set(state);
    const { container } = render(<TurnOnNote role="athlete" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("takes her to the center, and does not come back once hidden", async () => {
    const { unmount } = render(<TurnOnNote role="coach" />);
    expect(screen.getByRole("link", { name: "Activa las notificaciones para recibir avisos de tus clases." })).toHaveAttribute(
      "href",
      "/entrenador/notificaciones",
    );
    await click(screen.getByRole("button", { name: "Ocultar este aviso" }));
    expect(screen.queryByRole("note")).toBeNull();
    unmount();
    render(<TurnOnNote role="coach" />);
    expect(screen.queryByRole("note")).toBeNull();
  });
});

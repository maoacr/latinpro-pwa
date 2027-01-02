import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KEPT_PATHS } from "@/lib/offline/paths";
import type { KeptClass } from "@/lib/offline/summary";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  pathname: "/deportista",
  hasSignal: vi.fn(async () => false),
  keepPages: vi.fn(async () => undefined),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
  usePathname: () => mocks.pathname,
}));
vi.mock("@/lib/offline/copies", () => ({ keepPages: mocks.keepPages }));

import { ConnectionBanner, NEEDS_SIGNAL } from "./connection-banner";
import { OfflineCopies } from "./offline-copies";
import { NEEDS, NOTHING_LEFT, OfflinePage } from "./offline-page";
import { STILL_SILENT } from "./retry-button";

/** 1 Jan 2027, 15:42 in Bogotá. */
const KEPT_AT = "2027-01-01T20:42:00.000Z";
let online: boolean;
let answers: boolean;

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const network = async (isOn: boolean) => {
  online = isOn;
  answers = isOn;
  await act(async () => void window.dispatchEvent(new Event(isOn ? "online" : "offline")));
  await pass(0);
};
const see = (state: DocumentVisibilityState) => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(KEPT_AT) });
  online = true;
  answers = true;
  mocks.pathname = "/deportista";
  mocks.refresh.mockReset();
  mocks.keepPages.mockClear();
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (!answers) throw new TypeError("Failed to fetch");
      return new Response(null, { status: 200 });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("ConnectionBanner", () => {
  it("says nothing while there is signal", async () => {
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await pass(60_000);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says since when there is none, and brings the current data once it is back", async () => {
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await network(false);
    expect(screen.getByRole("status")).toHaveTextContent(
      `Sin conexión desde las 15:42. Lo que ves puede haber cambiado. ${NEEDS_SIGNAL}`,
    );
    await pass(60_000);
    expect(mocks.refresh).not.toHaveBeenCalled();
    await network(true);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not believe a network that answers nothing", async () => {
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await network(false);
    online = true;
    await act(async () => void window.dispatchEvent(new Event("online")));
    await pass(0);
    expect(screen.getByRole("status")).toHaveTextContent(/^Sin conexión/);
    expect(mocks.refresh).not.toHaveBeenCalled();
    answers = true;
    await pass(10_000);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
  });

  it("works again the next time", async () => {
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    for (const times of [1, 2]) {
      await network(false);
      expect(screen.getByRole("status")).toHaveTextContent(/^Sin conexión/);
      await network(true);
      expect(mocks.refresh).toHaveBeenCalledTimes(times);
    }
  });

  it("gives the date of a kept attendance, which does save without signal", async () => {
    mocks.pathname = "/entrenador/asistencia";
    vi.setSystemTime(new Date("2027-01-02T14:00:00Z"));
    answers = false;
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await pass(0);
    expect(screen.getByRole("status").textContent).toBe(
      "Sin conexión. Estos datos son del 1 de ene, 15:42 y pueden haber cambiado.",
    );
  });

  it("replaces at once a kept page that opened with signal", async () => {
    vi.setSystemTime(new Date("2027-01-02T14:00:00Z"));
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await pass(0);
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("leaves the words to the pages without signal", async () => {
    mocks.pathname = "/deportista/sin-conexion";
    render(<ConnectionBanner renderedAt={KEPT_AT} />);
    await network(false);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});

describe("OfflineCopies", () => {
  it("keeps the pages of her role for her, soon after it opens and when she leaves", async () => {
    render(<OfflineCopies role="coach" userId="laura" />);
    // First the screen she opened.
    await pass(2_000);
    expect(mocks.keepPages).not.toHaveBeenCalled();
    await pass(1_000);
    expect(mocks.keepPages).toHaveBeenCalledExactlyOnceWith(KEPT_PATHS.coach, "laura");
    see("hidden");
    expect(mocks.keepPages).toHaveBeenCalledTimes(1);
    await pass(60_000);
    see("visible");
    expect(mocks.keepPages).toHaveBeenCalledTimes(1);
    see("hidden");
    expect(mocks.keepPages).toHaveBeenCalledTimes(2);
  });

  it("keeps them at once when she leaves before that", () => {
    render(<OfflineCopies role="coach" userId="laura" />);
    see("hidden");
    expect(mocks.keepPages).toHaveBeenCalledExactlyOnceWith(KEPT_PATHS.coach, "laura");
  });

  it("waits for the signal", async () => {
    online = false;
    render(<OfflineCopies role="athlete" userId="sofia" />);
    expect(mocks.keepPages).not.toHaveBeenCalled();
    await network(true);
    expect(mocks.keepPages).toHaveBeenCalledExactlyOnceWith(KEPT_PATHS.athlete, "sofia");
  });
});

describe("OfflinePage", () => {
  const item = (change: Partial<KeptClass> = {}): KeptClass => ({
    date: "2027-01-01",
    startsAt: "16:00",
    endsAt: "18:00",
    title: "Nivel 1 novato",
    detail: "Gimnasia artística",
    state: "usual",
    ...change,
  });
  const classes = [item(), item({ date: "2027-01-04", state: "cancelled" })];
  const replace = vi.fn();

  function open(role: "athlete" | "coach" | "admin" = "athlete", wanted = "") {
    window.history.replaceState(null, "", `/x${wanted && `?de=${encodeURIComponent(wanted)}`}`);
    replace.mockReset();
    const { pathname, search } = window.location;
    vi.stubGlobal("location", { pathname, search, replace });
    return render(
      <OfflinePage
        role={role}
        renderedAt={KEPT_AT}
        classes={classes}
        until="2027-01-10"
        plan={role === "athlete" ? <p>Plan de enero</p> : null}
      />,
    );
  }

  beforeEach(() => {
    online = false;
    answers = false;
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("says that there is no signal and when its data is from", () => {
    open();
    expect(screen.getByText("Sin conexión. Estos datos son del 1 de ene, 15:42 y pueden haber cambiado.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Clases hasta el domingo 10 de enero" })).toBeInTheDocument();
    const today = screen.getByRole("region", { name: "Viernes 1 de enero" });
    expect(today).toHaveTextContent("Hoy · Viernes 1 de enero");
    expect(today).toHaveTextContent("16:00 a 18:00 · Nivel 1 novato");
    expect(within(screen.getByRole("region", { name: "Lunes 4 de enero" })).getByText("Cancelada")).toBeInTheDocument();
    expect(screen.getByText("Plan de enero")).toBeInTheDocument();
    expect(screen.getByText(NEEDS.athlete)).toBeInTheDocument();
  });

  it("never calls today the day it was kept", async () => {
    vi.setSystemTime(new Date("2027-01-03T14:00:00Z"));
    open();
    expect(screen.queryByText(/Hoy/)).toBeNull();
    expect(screen.queryByRole("region", { name: "Viernes 1 de enero" })).toBeNull();
    vi.setSystemTime(new Date("2027-01-04T23:00:00Z"));
    await pass(60_000);
    expect(screen.getByText(NOTHING_LEFT)).toBeInTheDocument();
  });

  it.each([
    ["athlete", "/deportista/pagos", "Pagos"],
    ["athlete", "/deportista/clases/personalizadas/agendar", "Agendar clase"],
    ["coach", "/entrenador/deportistas", "Deportistas"],
    ["admin", "/admin/paquetes/nuevo", "Paquetes"],
  ] as const)("says to the %s that %s needs a connection", (role, path, name) => {
    open(role, path);
    expect(screen.getByRole("note")).toHaveTextContent(`"${name}" necesita conexión. Se abrirá cuando vuelva la señal.`);
  });

  it.each(["", "/login", "/deportista", "/deportista/clases?vista=semana&dia=2", "/deportista/plan"])(
    "has what she wanted to see in %j",
    (path) => {
      open("athlete", path);
      expect(screen.queryByRole("note")).toBeNull();
    },
  );

  it("leads the staff to the attendance, which works without signal", () => {
    open("coach");
    expect(screen.getByRole("link", { name: "Pasar asistencia" })).toHaveAttribute("href", "/entrenador/asistencia");
  });

  it("goes by itself to the screen she wanted when the signal is back", async () => {
    open("athlete", "/deportista/pagos?x=1");
    await pass(30_000);
    expect(replace).not.toHaveBeenCalled();
    await network(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith("/deportista/pagos?x=1");
  });

  it("tries when she asks, and says when there is still none", async () => {
    open();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Reintentar" })));
    expect(screen.getByText(STILL_SILENT)).toBeInTheDocument();
    online = true;
    answers = true;
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Reintentar" })));
    expect(replace).toHaveBeenCalledWith("/deportista");
  });
});

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DeviceState, TurnOnResult } from "@/lib/notices/device";

import { NoticesStep } from "./notices-step";

const { device, platform, replace } = vi.hoisted(() => {
  let state: DeviceState = "off";
  const listeners = new Set<() => void>();
  return {
    replace: vi.fn(),
    platform: { android: false, installed: false },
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
      check: vi.fn(),
      turnOn: vi.fn(async (): Promise<TurnOnResult> => "on"),
    },
  };
});
vi.mock("@/lib/notices/device", async (original) => ({
  ...(await original<typeof import("@/lib/notices/device")>()),
  pushDevice: device,
  isAndroid: () => platform.android,
  isInstalled: () => platform.installed,
}));
vi.mock("@/app/notificaciones/actions", () => ({ saveDeviceAction: vi.fn() }));
const router = { replace };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

/** A press, with what it starts finished. */
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));

const press = (name: string) => click(screen.getByRole("button", { name }));
const title = (name: string) => screen.findByRole("heading", { level: 1, name });

describe("NoticesStep", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    platform.android = false;
    platform.installed = false;
    device.set("off");
    device.turnOn.mockImplementation(async () => {
      device.set("on");
      return "on";
    });
  });
  afterEach(cleanup);

  it("turns them on and goes on", async () => {
    render(<NoticesStep userId="sofia" />);
    expect(device.check).toHaveBeenCalledWith("sofia");
    await press("Activar notificaciones");
    expect(await title("Notificaciones activadas")).toHaveFocus();
    expect(replace).not.toHaveBeenCalled();
    await press("Continuar");
    expect(replace).toHaveBeenCalledWith("/deportista");
  });

  it("shows how to install it on Android after turning them on, and not from the installed app", async () => {
    platform.android = true;
    render(<NoticesStep userId="sofia" />);
    await press("Activar notificaciones");
    await press("Continuar");
    expect(await title("Instala la app en tu Android")).toBeInTheDocument();
    await press("Omitir por ahora");
    expect(replace).toHaveBeenCalledOnce();
  });

  it("explains how to undo a no, and lets her go on", async () => {
    device.turnOn.mockImplementation(async () => {
      device.set("denied");
      return "denied";
    });
    render(<NoticesStep userId="sofia" />);
    await press("Activar notificaciones");
    expect(await title("Notificaciones desactivadas")).toBeInTheDocument();
    await press("Ver cómo activarlas");
    expect(screen.getByRole("list", { name: "Pasos para activar las notificaciones" })).toBeInTheDocument();
    await press("Continuar sin notificaciones");
    expect(replace).toHaveBeenCalledWith("/deportista");
  });

  it("lets her try again after an error or closing the question", async () => {
    device.turnOn.mockResolvedValueOnce("dismissed").mockResolvedValueOnce("error");
    render(<NoticesStep userId="sofia" />);
    await press("Activar notificaciones");
    expect(screen.queryByRole("alert")).toBeNull();
    await press("Activar notificaciones");
    expect(screen.getByRole("alert")).toHaveTextContent("No pudimos activar las notificaciones");
    await press("Ahora no");
    expect(replace).toHaveBeenCalledWith("/deportista");
  });

  it("an iPhone in Safari has to install the app first", async () => {
    device.set("install");
    render(<NoticesStep userId="sofia" />);
    expect(await title("Instala la app en tu iPhone")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    await press("Ya la instalé");
    expect(replace).toHaveBeenCalledWith("/deportista");
  });

  it.each(["on", "denied", "unsupported", "unavailable"] as const)("does not stop her when it is %s", async (state) => {
    device.set("checking");
    render(<NoticesStep userId="sofia" />);
    expect(replace).not.toHaveBeenCalled();
    act(() => device.set(state));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/deportista"));
    expect(screen.queryByRole("heading")).toBeNull();
  });
});

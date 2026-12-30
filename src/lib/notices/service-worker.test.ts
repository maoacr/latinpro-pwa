// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { beforeEach, describe, expect, it, vi } from "vitest";

/* The notices of the phone in public/sw.js: what it shows, and where a tap takes her. */

const ORIGIN = "https://app.test";
const CENTER = "/deportista/notificaciones";
const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

type Window = { postMessage: () => void; focus: () => void; navigate: (url: string) => Promise<unknown> };

function startWorker() {
  const listeners: Record<string, (event: unknown) => void> = {};
  const state = {
    windows: [] as Window[],
    shown: [] as { close: () => void }[],
    openWindow: vi.fn(async () => null),
    showNotification: vi.fn(async (title: string, options: { body: string }) => void [title, options]),
  };
  const self = {
    location: { origin: ORIGIN },
    clients: { matchAll: async () => state.windows, openWindow: state.openWindow },
    registration: { showNotification: state.showNotification, getNotifications: async () => state.shown },
    addEventListener: (type: string, listener: (event: unknown) => void) => void (listeners[type] = listener),
  };
  const caches = { delete: async () => true };
  runInNewContext(source, { self, caches, URL, Set, Promise, Object });
  return {
    ...state,
    setWindows: (windows: Window[]) => void state.windows.push(...windows),
    setShown: (shown: { close: () => void }[]) => void state.shown.push(...shown),
    async fire(type: string, event: object) {
      const work: Promise<unknown>[] = [];
      listeners[type]({ ...event, waitUntil: (promise: Promise<unknown>) => work.push(promise) });
      await Promise.all(work);
    },
  };
}

const openWindow = () => ({ postMessage: vi.fn(), focus: vi.fn(), navigate: vi.fn(async (): Promise<unknown> => null) });

describe("notices of the phone", () => {
  let worker: ReturnType<typeof startWorker>;
  beforeEach(() => void (worker = startWorker()));

  const message = { id: "n1", title: "Clase cancelada", body: "La clase de hoy a las 16:00 no se hará.", url: CENTER };

  it("shows what the server sends, once per notice", async () => {
    await worker.fire("push", { data: { json: () => message } });
    expect(worker.showNotification).toHaveBeenCalledWith(
      "Clase cancelada",
      expect.objectContaining({ body: message.body, tag: "n1", data: { url: CENTER }, icon: "/brand/app-icon-192.png" }),
    );
  });

  it.each([
    ["nothing", null],
    [
      "something it cannot read",
      {
        json: () => {
          throw new SyntaxError("not JSON");
        },
      },
    ],
  ])("shows general words when it gets %s", async (_, data) => {
    await worker.fire("push", { data });
    expect(worker.showNotification).toHaveBeenCalledWith(
      "Latin Pro",
      expect.objectContaining({ body: "Tienes una notificación nueva." }),
    );
  });

  it("tells the open screens", async () => {
    const client = openWindow();
    worker.setWindows([client]);
    await worker.fire("push", { data: { json: () => message } });
    expect(client.postMessage).toHaveBeenCalledWith({ type: "notice" });
  });

  const tap = async (url?: string) => {
    const close = vi.fn();
    await worker.fire("notificationclick", { notification: { close, data: url ? { url } : null } });
    expect(close).toHaveBeenCalled();
  };

  it("opens the app", async () => {
    await tap(CENTER);
    expect(worker.openWindow).toHaveBeenCalledWith(ORIGIN + CENTER);
  });

  it("uses the window that is already open", async () => {
    const client = openWindow();
    worker.setWindows([client]);
    await tap(CENTER);
    expect(client.navigate).toHaveBeenCalledWith(ORIGIN + CENTER);
    expect(client.focus).toHaveBeenCalled();
    expect(worker.openWindow).not.toHaveBeenCalled();
  });

  it("opens another when that one cannot be moved", async () => {
    const client = openWindow();
    client.navigate.mockRejectedValue(new TypeError("not controlled"));
    worker.setWindows([client]);
    await tap(CENTER);
    expect(worker.openWindow).toHaveBeenCalledWith(ORIGIN + CENTER);
  });

  it("never leaves the app", async () => {
    await tap("https://evil.test/login");
    expect(worker.openWindow).toHaveBeenCalledWith(ORIGIN);
  });

  it("takes the notices off the screen when nobody is signed in", async () => {
    const close = vi.fn();
    worker.setShown([{ close }]);
    await worker.fire("message", { data: { type: "forget" } });
    expect(close).toHaveBeenCalled();
  });
});

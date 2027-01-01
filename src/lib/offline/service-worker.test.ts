// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { KEPT_PATHS, NO_SIGNAL_PATH, OFFLINE_PATH } from "./paths";

/*
 * public/sw.js running in a small copy of its environment: what it keeps, what it answers
 * without signal and when it deletes the copies, which hold names of athletes.
 */

const ORIGIN = "https://app.test";
const LAURA = "11111111-1111-4111-8111-111111111111";
const SOFIA = "33333333-3333-4333-8333-333333333333";
const COPY = OFFLINE_PATH.coach;
const ATTENDANCE = "/entrenador/asistencia";
const DAY_MS = 24 * 60 * 60 * 1000;
const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

type Target = string | { url: string };
const href = (target: Target) => new URL(typeof target === "string" ? target : target.url, ORIGIN).href;

class FakeCache {
  entries = new Map<string, Response>();
  /** The phone has no space left. */
  isFull = false;
  match = async (target: Target) => this.entries.get(href(target))?.clone();
  put = async (target: Target, response: Response) => {
    if (this.isFull) throw new DOMException("no space", "QuotaExceededError");
    this.entries.set(href(target), response);
  };
  delete = async (target: Target) => this.entries.delete(href(target));
  keys = async () => [...this.entries.keys()].map((url) => ({ url }));
  paths = () => [...this.entries.keys()].map((url) => url.replace(ORIGIN, "")).sort();
}

class WorkerResponse extends Response {
  static redirect(path: string) {
    return new Response(null, { status: 302, headers: { Location: path } });
  }
}

function startWorker(fetch: (target: Target) => Promise<Response>) {
  const stores = new Map<string, FakeCache>();
  const clock = { now: Date.parse("2027-01-01T20:42:00Z") };
  /** Timers of the worker, run by hand: how long it waits for a slow network. */
  const waits: Array<{ ms: number; end: () => void }> = [];
  const open = (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name)!;
  const caches = {
    open: async (name: string) => open(name),
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
  };
  const listeners: Record<string, (event: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    clients: { claim: vi.fn(), matchAll: async () => [] },
    registration: { getNotifications: async () => [], showNotification: vi.fn(async () => undefined) },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, listener: (event: unknown) => void) => void (listeners[type] = listener),
  };
  runInNewContext(source, {
    self,
    caches,
    fetch,
    URL,
    Set,
    Promise,
    Object,
    Response: WorkerResponse,
    Date: { now: () => clock.now, parse: Date.parse },
    setTimeout: (end: (value: unknown) => void, ms: number, value: unknown) => waits.push({ ms, end: () => end(value) }),
  });

  async function fire(type: string, event: object = {}) {
    const work: Promise<unknown>[] = [];
    listeners[type]({ ...event, waitUntil: (promise: Promise<unknown>) => work.push(promise) });
    await Promise.all(work);
  }
  return {
    caches,
    clock,
    waits,
    fire,
    store: open,
    pages: () => stores.get("latinpro-pages-v1")?.paths() ?? [],
    assets: () => stores.get("latinpro-assets-v1")?.paths() ?? [],
    basics: () => stores.get("latinpro-basics-v1")?.paths() ?? [],
    send: (data: unknown) => fire("message", { data }),
    /** What the page gets, or null when the worker leaves the request alone. */
    request(path: string, { mode = "navigate", method = "GET", referrer = "" } = {}): Promise<Response> | null {
      let answer: Promise<Response> | null = null;
      const url = path.startsWith("http") ? path : ORIGIN + path;
      listeners.fetch({
        request: { url, mode, method, referrer },
        respondWith: (promise: Promise<Response>) => (answer = promise),
      });
      return answer;
    },
  };
}

const html = (version: string) => `
  <link rel="stylesheet" href="/_next/static/css/${version}.css"/>
  <img srcSet="/_next/image?url=%2Flogo.webp&amp;w=48&amp;q=75 1x, /_next/image?url=%2Flogo.webp&amp;w=96&amp;q=75 2x"/>
  <script src="/_next/static/chunks/${version}.js?dpl=1"></script>
  <script>self.__next_f.push([1,"[\\"/_next/static/chunks/client-${version}.js\\"]"])</script>`;

const redirected = () => Object.defineProperty(new Response("login"), "redirected", { value: true });

describe("service worker", () => {
  let hasSignal: boolean;
  /** What the server answers for a page. */
  let page: (path: string) => Response;
  /** Files of the app that do not arrive. */
  let missing: string[];
  let asked: string[];
  let worker: ReturnType<typeof startWorker>;

  beforeEach(() => {
    hasSignal = true;
    page = (path) => new Response(html("one") + path);
    missing = [];
    asked = [];
    worker = startWorker(async (target) => {
      const path = href(target).replace(ORIGIN, "");
      asked.push(path);
      if (!hasSignal) throw new TypeError("Failed to fetch");
      if (!path.startsWith("/_next/")) return page(path);
      return missing.includes(path) ? new Response("gone", { status: 404 }) : new Response(`asset ${path}`);
    });
  });
  const keep = (paths: readonly string[] = KEPT_PATHS.coach, owner: string = LAURA) =>
    worker.send({ type: "keep", paths, owner });
  const open = async (path: string, options?: { mode?: string; referrer?: string }) => (await worker.request(path, options))!;
  const text = async (path: string, options?: { mode: string }) => (await open(path, options)).text();
  const place = async (path: string) => (await open(path)).headers.get("Location");
  const wanting = (copy: string, path: string) => `${copy}?de=${encodeURIComponent(path)}`;

  it("knows the same pages as the app", async () => {
    for (const paths of Object.values(KEPT_PATHS)) {
      await keep(paths);
      expect(worker.pages()).toEqual(expect.arrayContaining([...paths]));
    }
    expect(worker.basics()).toContain(NO_SIGNAL_PATH);
  });

  describe("what it keeps", () => {
    it("keeps the pages with the files they name", async () => {
      await keep();
      expect(worker.pages()).toEqual([ATTENDANCE, COPY]);
      expect(worker.assets()).toEqual([
        "/_next/image?url=%2Flogo.webp&w=48&q=75",
        "/_next/image?url=%2Flogo.webp&w=96&q=75",
        "/_next/static/chunks/client-one.js",
        "/_next/static/chunks/one.js?dpl=1",
        "/_next/static/css/one.css",
      ]);
    });

    it("keeps no other page, and never the screens with health data, money or documents (ADR-0036)", async () => {
      const athlete = "/entrenador/deportistas/6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
      const others = ["/admin/pagos", "/deportista", "/deportista/documentos", "/entrenador/deportistas", athlete];
      await keep(others);
      expect(worker.pages()).toEqual([]);
      for (const path of others) await text(path);
      expect(worker.pages()).toEqual([]);
    });

    it("drops the files of the version before", async () => {
      await keep();
      page = () => new Response(html("two"));
      await keep();
      expect(worker.assets().filter((path) => path.includes("one"))).toEqual([]);
      expect(worker.assets()).toContain("/_next/static/css/two.css");
    });

    it("keeps the copy it has without signal or after an error of the server", async () => {
      await keep();
      page = () => new Response("error", { status: 500 });
      await keep();
      hasSignal = false;
      await keep();
      expect(await text(COPY)).toContain(html("one"));
    });

    it("keeps the copy it has when a part of the new one failed on the server", async () => {
      await keep();
      page = () => new Response(`${html("two")}<script>$RX("B:3","3732786")</script>`);
      await keep();
      hasSignal = false;
      expect(await text(COPY)).toContain(html("one"));
    });

    it("keeps the copy it has when a script of the new one does not arrive", async () => {
      await keep();
      page = () => new Response(html("two"));
      missing = ["/_next/static/chunks/two.js?dpl=1"];
      await keep();
      hasSignal = false;
      expect(await text(COPY)).toContain(html("one"));
      expect(await text("/_next/static/css/one.css", { mode: "no-cors" })).toBe("asset /_next/static/css/one.css");
    });

    it("keeps the copy it has when the phone has no space", async () => {
      await keep();
      page = () => new Response(html("two"));
      worker.store("latinpro-assets-v1").isFull = true;
      await keep();
      hasSignal = false;
      expect(await text(COPY)).toContain(html("one"));
    });

    it("understands a screen of the version before, which asked for one page", async () => {
      await worker.send({ type: "keep", path: ATTENDANCE });
      expect(worker.pages()).toEqual([ATTENDANCE]);
    });
  });

  describe("without signal", () => {
    beforeEach(async () => {
      await keep();
      hasSignal = false;
    });

    it("opens the attendance and its files, whatever class the address names", async () => {
      expect(await text(`${ATTENDANCE}?clase=g_2026-12-30_1600`)).toBe(html("one") + ATTENDANCE);
      expect(await text("/_next/static/css/one.css", { mode: "no-cors" })).toBe("asset /_next/static/css/one.css");
    });

    it("leads every other screen of her area to her copy, with the address she wanted", async () => {
      for (const path of ["/entrenador", "/entrenador/agenda?dia=3", "/entrenador/deportistas"]) {
        expect(await place(path)).toBe(wanting(COPY, path));
      }
      expect(await text(wanting(COPY, "/entrenador"))).toBe(html("one") + COPY);
    });

    it("opens it from the icon of the installed app, which starts on the login", async () => {
      expect(await place("/login")).toBe(wanting(COPY, "/login"));
    });

    it("does not open it from the area of another role", async () => {
      expect(await place("/deportista/pagos")).toBe(wanting(NO_SIGNAL_PATH, "/deportista/pagos"));
    });

    it("opens the attendance when that is all there is", async () => {
      await worker.store("latinpro-pages-v1").delete(COPY);
      expect(await place("/entrenador")).toBe(ATTENDANCE);
      expect(await place("/login")).toBe(ATTENDANCE);
    });

    it("leaves the first login and the public page to the browser (L101)", () => {
      for (const path of ["/", "/bienvenida", "/bienvenida/terminos", "/sesion-expirada"]) {
        expect(worker.request(path)).toBeNull();
      }
    });
  });

  it("says there is nothing to read where nothing was kept, and then only the browser can", async () => {
    await keep();
    await worker.send({ type: "forget" });
    hasSignal = false;
    expect(await place("/entrenador")).toBe(wanting(NO_SIGNAL_PATH, "/entrenador"));
    expect(await text(wanting(NO_SIGNAL_PATH, "/entrenador"))).toContain(NO_SIGNAL_PATH);
    expect(await text("/_next/static/css/one.css", { mode: "no-cors" })).toBe("asset /_next/static/css/one.css");
    worker.store("latinpro-basics-v1").entries.clear();
    await expect(worker.request("/entrenador")).rejects.toThrow("Failed to fetch");
  });

  describe("with signal", () => {
    it("uses the network", async () => {
      await keep();
      page = (path) => new Response(`fresh ${path}`);
      for (const path of [ATTENDANCE, "/entrenador", "/login", "/deportista/pagos"]) {
        expect(await text(path)).toBe(`fresh ${path}`);
      }
    });

    it("leaves everything else alone", () => {
      expect(worker.request("/api/asistencia", { mode: "cors", method: "POST" })).toBeNull();
      expect(worker.request("/api/asistencia?x=1", { mode: "cors" })).toBeNull();
      expect(worker.request("/manifest.webmanifest", { mode: "cors" })).toBeNull();
      expect(worker.request(`${ATTENDANCE}?_rsc=1`, { mode: "cors" })).toBeNull();
      expect(worker.request("/entrenador/deportistas?_rsc=1", { mode: "cors" })).toBeNull();
      expect(worker.request("https://other.test/_next/static/a.js", { mode: "no-cors" })).toBeNull();
    });

    it("does not wait forever for a network that does not answer", async () => {
      await keep();
      page = () => new Promise(() => {}) as never;
      const late = async (path: string, referrer = "") => {
        worker.waits.length = 0;
        const answer = open(path, { referrer });
        await vi.waitFor(() => expect(worker.waits).toHaveLength(1));
        const [{ ms, end }] = worker.waits;
        end();
        return [ms, (await answer).headers.get("Location")];
      };
      expect(await late(ATTENDANCE)).toEqual([5000, null]);
      expect(await late("/entrenador/agenda")).toEqual([10_000, wanting(COPY, "/entrenador/agenda")]);
    });

    it("waits as long as it takes when she comes back from the page without signal", async () => {
      await keep();
      page = () => new Response("fresh");
      const answer = await open("/entrenador/agenda", { referrer: `${ORIGIN}${wanting(COPY, "/entrenador/agenda")}` });
      expect(await answer.text()).toBe("fresh");
      expect(worker.waits).toEqual([]);
    });
  });

  describe("when it deletes the copies", () => {
    it.each([
      ["there is no session, or the account was deactivated", redirected],
      [
        "she belongs somewhere else, once it began to answer",
        () => new Response(`${html("two")}<template data-dgst="NEXT_REDIRECT;replace;/login;307;"></template>`),
      ],
      ["the session is refused", () => new Response("no", { status: 401 })],
    ])("deletes all of them when the server says that %s", async (_, answer) => {
      await keep();
      page = answer;
      await keep([COPY]);
      expect([...worker.pages(), ...worker.assets()]).toEqual([]);
    });

    it.each(["forget", "forget-copies"])("deletes everything of hers on %s", async (type) => {
      await keep();
      await worker.send({ type });
      expect([...worker.pages(), ...worker.assets()]).toEqual([]);
    });

    it("does not keep a page that was on its way when she signed out", async () => {
      let arrive = () => {};
      const arrived = new Promise<void>((resolve) => (arrive = resolve));
      page = () => arrived.then(() => new Response(html("one"))) as never;
      const keeping = keep();
      await vi.waitFor(() => expect(asked).toContain(COPY));
      await worker.send({ type: "forget" });
      page = redirected;
      arrive();
      await keeping;
      expect(worker.pages()).toEqual([]);
    });

    it("deletes the ones of whoever was signed in before, also without signal", async () => {
      await keep();
      hasSignal = false;
      await keep(KEPT_PATHS.coach, SOFIA);
      expect(worker.pages()).toEqual([]);
    });

    it("keeps whose copy it is when it is renewed after a sync", async () => {
      await keep();
      await worker.send({ type: "keep", paths: [ATTENDANCE] });
      hasSignal = false;
      await keep();
      expect(worker.pages()).toEqual([ATTENDANCE, COPY]);
    });

    it("does not open one of more than a week", async () => {
      await keep();
      hasSignal = false;
      worker.clock.now += 7 * DAY_MS;
      expect(await place("/entrenador")).toBe(wanting(COPY, "/entrenador"));
      worker.clock.now += 1;
      expect(await place("/entrenador")).toBe(wanting(NO_SIGNAL_PATH, "/entrenador"));
      expect(worker.pages()).toEqual([]);
    });

    it.each(["push", "activate"])("lets go of the old ones on %s", async (type) => {
      await keep();
      worker.clock.now += 8 * DAY_MS;
      await worker.fire(type);
      expect(worker.pages()).toEqual([]);
    });

    it("gives a week to the copies of the version before, from when the server answered", async () => {
      const old = (date: string) => new Response(html("one"), { headers: { Date: date } });
      const pages = worker.store("latinpro-pages-v1");
      await pages.put(ATTENDANCE, old("Fri, 01 Jan 2027 10:00:00 GMT"));
      await pages.put("/admin/asistencia", old("Fri, 18 Dec 2026 10:00:00 GMT"));
      await worker.fire("activate");
      expect(worker.pages()).toEqual([ATTENDANCE]);
    });

    it("deletes the caches of earlier versions and no others", async () => {
      await worker.caches.open("latinpro-pages-v0");
      await worker.caches.open("someone-else");
      await keep();
      await worker.fire("activate");
      expect(await worker.caches.keys()).toEqual(
        expect.arrayContaining(["someone-else", "latinpro-pages-v1", "latinpro-assets-v1", "latinpro-basics-v1"]),
      );
      expect(await worker.caches.keys()).not.toContain("latinpro-pages-v0");
    });
  });
});

// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { beforeEach, describe, expect, it, vi } from "vitest";

/*
 * public/sw.js running in a small copy of its environment: what it keeps, what it answers
 * without signal and when it deletes the pages, which hold names of athletes.
 */

const ORIGIN = "https://app.test";
const PAGE = "/entrenador/asistencia";
const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");

const href = (target: string | { url: string }) => new URL(typeof target === "string" ? target : target.url, ORIGIN).href;

class FakeCache {
  entries = new Map<string, Response>();
  match = async (target: string | { url: string }) => this.entries.get(href(target))?.clone();
  put = async (target: string | { url: string }, response: Response) => void this.entries.set(href(target), response);
  delete = async (target: string | { url: string }) => this.entries.delete(href(target));
  keys = async () => [...this.entries.keys()].map((url) => ({ url }));
  paths = () => [...this.entries.keys()].map((url) => url.replace(ORIGIN, "")).sort();
}

function startWorker(fetch: (target: string | { url: string }) => Promise<Response>) {
  const stores = new Map<string, FakeCache>();
  const caches = {
    open: async (name: string) => stores.get(name) ?? stores.set(name, new FakeCache()).get(name)!,
    delete: async (name: string) => stores.delete(name),
    keys: async () => [...stores.keys()],
  };
  const listeners: Record<string, (event: unknown) => void> = {};
  const self = {
    location: { origin: ORIGIN },
    clients: { claim: vi.fn(), matchAll: async () => [] },
    registration: { getNotifications: async () => [] },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, listener: (event: unknown) => void) => void (listeners[type] = listener),
  };
  const ResponseWithRedirect = Object.assign(
    function () {},
    { redirect: (path: string) => new Response(null, { status: 302, headers: { Location: path } }) },
  );
  runInNewContext(source, { self, caches, fetch, URL, Set, Promise, Object, setTimeout, Response: ResponseWithRedirect });

  return {
    caches,
    pages: () => stores.get("latinpro-pages-v1")?.paths() ?? [],
    assets: () => stores.get("latinpro-assets-v1")?.paths() ?? [],
    async send(data: unknown) {
      const work: Promise<unknown>[] = [];
      listeners.message({ data, waitUntil: (promise: Promise<unknown>) => work.push(promise) });
      await Promise.all(work);
    },
    async activate() {
      const work: Promise<unknown>[] = [];
      listeners.activate({ waitUntil: (promise: Promise<unknown>) => work.push(promise) });
      await Promise.all(work);
    },
    /** What the page gets, or null when the worker leaves the request alone. */
    request(path: string, { mode = "navigate", method = "GET" } = {}): Promise<Response> | null {
      let answer: Promise<Response> | null = null;
      const url = path.startsWith("http") ? path : ORIGIN + path;
      listeners.fetch({ request: { url, mode, method }, respondWith: (promise: Promise<Response>) => (answer = promise) });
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
  let page: () => Response;
  let worker: ReturnType<typeof startWorker>;

  beforeEach(() => {
    hasSignal = true;
    page = () => new Response(html("one"));
    worker = startWorker(async (target) => {
      if (!hasSignal) throw new TypeError("Failed to fetch");
      const path = href(target).replace(ORIGIN, "");
      return path.startsWith("/_next/") ? new Response(`asset ${path}`) : path.startsWith(PAGE) ? page() : new Response("other");
    });
  });
  const keep = () => worker.send({ type: "keep", path: PAGE });
  const text = async (path: string, options?: { mode: string }) => (await worker.request(path, options))!.text();

  it("keeps the page with the files it names", async () => {
    await keep();
    expect(worker.pages()).toEqual([PAGE]);
    expect(worker.assets()).toEqual([
      "/_next/image?url=%2Flogo.webp&w=48&q=75",
      "/_next/image?url=%2Flogo.webp&w=96&q=75",
      "/_next/static/chunks/client-one.js",
      "/_next/static/chunks/one.js?dpl=1",
      "/_next/static/css/one.css",
    ]);
  });

  it("opens the page and its files without signal, whatever class the address names", async () => {
    await keep();
    hasSignal = false;
    expect(await text(`${PAGE}?clase=g_2026-12-30_1600`)).toBe(html("one"));
    expect(await text("/_next/static/css/one.css", { mode: "no-cors" })).toBe("asset /_next/static/css/one.css");
  });

  it("opens it from the home of the role, the only other address it answers", async () => {
    await keep();
    hasSignal = false;
    expect((await worker.request("/entrenador"))!.headers.get("Location")).toBe(PAGE);
    expect(worker.request("/entrenador/agenda")).toBeNull();
    expect(worker.request("/deportista/pagos")).toBeNull();
  });

  it("opens it from the icon of the installed app, which starts on the login", async () => {
    await keep();
    expect(await text("/login")).toBe("other");
    hasSignal = false;
    expect((await worker.request("/login"))!.headers.get("Location")).toBe(PAGE);
  });

  it("uses the network while there is one", async () => {
    await keep();
    page = () => new Response("fresh");
    expect(await text(PAGE)).toBe("fresh");
    expect(await text("/entrenador")).toBe("other");
  });

  it("leaves everything else alone", () => {
    expect(worker.request("/api/asistencia", { mode: "cors", method: "POST" })).toBeNull();
    expect(worker.request("/api/asistencia?x=1", { mode: "cors" })).toBeNull();
    expect(worker.request(`${PAGE}?_rsc=1`, { mode: "cors" })).toBeNull();
    expect(worker.request("https://other.test/_next/static/a.js", { mode: "no-cors" })).toBeNull();
  });

  it("drops the files of the version before", async () => {
    await keep();
    page = () => new Response(html("two"));
    await keep();
    expect(worker.assets().filter((path) => path.includes("one"))).toEqual([]);
    expect(worker.assets()).toContain("/_next/static/css/two.css");
  });

  it("deletes the page when the server says there is no session", async () => {
    await keep();
    page = redirected;
    await keep();
    expect(worker.pages()).toEqual([]);
  });

  it("keeps the copy it has without signal or after an error of the server", async () => {
    await keep();
    page = () => new Response("error", { status: 500 });
    await keep();
    hasSignal = false;
    await keep();
    expect(await text(PAGE)).toBe(html("one"));
  });

  it("deletes everything on the login screen", async () => {
    await keep();
    await worker.send({ type: "forget" });
    expect([...worker.pages(), ...worker.assets()]).toEqual([]);
  });

  it("does not keep any other page", async () => {
    await worker.send({ type: "keep", path: "/admin/pagos" });
    expect(worker.pages()).toEqual([]);
  });

  it("never touches the screens with health data (ADR-0036)", async () => {
    const athlete = "/entrenador/deportistas/6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";
    for (const path of ["/entrenador/deportistas", athlete]) {
      await worker.send({ type: "keep", path });
      expect(worker.request(path)).toBeNull();
      expect(worker.request(`${path}?_rsc=1`, { mode: "cors" })).toBeNull();
    }
    expect(worker.pages()).toEqual([]);
  });

  it("deletes the caches of earlier versions and no others", async () => {
    await worker.caches.open("latinpro-pages-v0");
    await worker.caches.open("someone-else");
    await worker.activate();
    expect(await worker.caches.keys()).toEqual(["someone-else"]);
  });
});

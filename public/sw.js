/*
 * Service worker of the app. It has two jobs: what opens without signal and, at the end of the
 * file, the notices of the phone (ADR-0039).
 *
 * Without signal (ADR-0027) it keeps, for whoever is signed in on this device:
 * - her "Sin conexión" page, with the classes and the plan she saw last, and
 * - for the coach and the admin, "Asistencia", which also marks without signal.
 * Any other screen of her area leads to the first one, which says what needs a connection.
 * With nothing kept, a page without data of anybody says it.
 *
 * The app asks for the copies ("keep"). They hold names, so they are deleted when the server
 * says there is no session, on the login page, when she signs out, when somebody else signs in
 * and after a week. Everything else goes to the network and is never kept.
 */

const PAGES = "latinpro-pages-v1";
const ASSETS = "latinpro-assets-v1";
/** The page without data of anybody, with its files: it stays when the copies are deleted. */
const BASICS = "latinpro-basics-v1";
const CACHES = new Set([PAGES, ASSETS, BASICS]);

/** Home of each role → what it keeps: first its "Sin conexión" (src/lib/offline/paths.ts). */
const AREAS = {
  "/deportista": ["/deportista/sin-conexion"],
  "/entrenador": ["/entrenador/sin-conexion", "/entrenador/asistencia"],
  "/admin": ["/admin/sin-conexion", "/admin/asistencia"],
};
const KEPT = new Set(Object.values(AREAS).flat());
const NO_SIGNAL = "/sin-conexion";
const OFFLINE_PAGES = new Set([NO_SIGNAL, ...Object.values(AREAS).map(([page]) => page)]);
const LOGIN = "/login";

/** When it was kept, and for whom. */
const KEPT_AT = "x-latinpro-kept-at";
const OWNER = "x-latinpro-owner";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** With a copy of the same page at hand, a slow network counts as no network. */
const OWN_COPY_TIMEOUT_MS = 5000;
/** The same when what is at hand is another page. */
const OTHER_PAGE_TIMEOUT_MS = 10000;

const areaOf = (pathname) =>
  Object.keys(AREAS).find((home) => pathname === home || pathname.startsWith(`${home}/`)) ?? null;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith("latinpro-") && !CACHES.has(name));
      await Promise.all(old.map((name) => caches.delete(name)));
      await dropExpired();
      await self.clients.claim();
    })(),
  );
});

/* -- Copies ------------------------------------------------------------------------------- */

/** Copies made by an earlier version of this file only say when the server answered. */
const keptAt = (page) => Number(page.headers.get(KEPT_AT)) || Date.parse(page.headers.get("date"));
const isCurrent = (page) => Date.now() - keptAt(page) <= MAX_AGE_MS;

/** The copy of a page; one that is too old is deleted and not given. */
async function kept(path) {
  const pages = await caches.open(PAGES);
  const page = await pages.match(path);
  if (!page || isCurrent(page)) return page;
  await pages.delete(path);
  return undefined;
}

/** Deletes the copies `isWanted` refuses. */
async function prune(isWanted) {
  const pages = await caches.open(PAGES);
  for (const request of await pages.keys()) {
    if (!isWanted(await pages.match(request))) await pages.delete(request);
  }
}

const dropExpired = () => prune(isCurrent);

const copyOf = (html, headers) =>
  new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", [KEPT_AT]: String(Date.now()), ...headers } });

/** Scripts, styles, fonts and optimized images named in the HTML of a page. */
function assetsOf(html) {
  const found = html.replaceAll("&amp;", "&").match(/\/_next\/(?:static\/|image\?)[^"'\\\s,<>)]+/g) ?? [];
  return [...new Set(found)];
}

/** A part of the page failed on the server once it had begun to answer: React marks where. */
const isBroken = (html) => html.includes("$RX(") || html.includes("data-dgst=");
/** The same when that part sent her to another page: she is not who it was for. */
const isRedirect = (html) => isBroken(html) && html.includes("NEXT_REDIRECT;");

/** Without one of its scripts or styles a page does not open: then there is no copy. */
async function keepAssets(html, cache) {
  await Promise.all(
    assetsOf(html).map(async (url) => {
      if (await cache.match(url)) return;
      const asset = await fetch(url).catch(() => null);
      if (asset?.ok) await cache.put(url, asset);
      else if (url.startsWith("/_next/static/")) throw new Error(`not kept: ${url}`);
    }),
  );
}

/** Files of earlier versions of the app, no longer named by a kept page. */
async function dropUnusedAssets(pages, assets) {
  const used = new Set();
  for (const request of await pages.keys()) {
    const page = await pages.match(request);
    for (const url of assetsOf(await page.text())) used.add(new URL(url, self.location.origin).href);
  }
  const unused = (await assets.keys()).filter((request) => !used.has(request.url));
  await Promise.all(unused.map((request) => assets.delete(request)));
}

const read = (path, credentials) =>
  fetch(path, { credentials, cache: "no-store", headers: { Accept: "text/html" } }).catch(() => null);

/** Grows each time the copies are deleted: a page asked for before is not kept after. */
let deletions = 0;

async function forgetCopies() {
  deletions += 1;
  await Promise.all([caches.delete(PAGES), caches.delete(ASSETS)]);
}

async function keep(path, owner) {
  const before = deletions;
  const response = await read(path, "same-origin");
  if (!response) return; // No signal: the copy it has stays.
  const html = await response.text();
  if (response.redirected || response.status === 401 || response.status === 403 || isRedirect(html)) {
    // No session, an account that was deactivated, or a step of the first login to do.
    await forgetCopies();
    return;
  }
  // "No pudimos cargar esta sección" does not take the place of what she could read.
  if (!response.ok || isBroken(html)) return;

  const pages = await caches.open(PAGES);
  const assets = await caches.open(ASSETS);
  await keepAssets(html, assets);
  if (before !== deletions) return;
  await pages.put(path, copyOf(html, { [OWNER]: owner ?? (await pages.match(path))?.headers.get(OWNER) ?? "" }));
  await dropUnusedAssets(pages, assets);
}

async function keepBasics() {
  const basics = await caches.open(BASICS);
  const page = await basics.match(NO_SIGNAL);
  if (page && isCurrent(page)) return;
  const response = await read(NO_SIGNAL, "omit");
  if (!response?.ok || response.redirected) return;
  const html = await response.text();
  await keepAssets(html, basics);
  await basics.put(NO_SIGNAL, copyOf(html));
}

/** One after the other: each one deletes the files that no kept page names. */
let work = Promise.resolve();

function keepAll(paths, owner) {
  work = work.then(async () => {
    try {
      // Somebody else was here before.
      if (owner) await prune((page) => page.headers.get(OWNER) === owner);
      for (const path of paths) if (KEPT.has(path)) await keep(path, owner);
      await keepBasics();
    } catch {
      // No space, or a file that did not arrive: the copy it has stays.
    }
  });
  return work;
}

async function closeNotices() {
  for (const notice of await self.registration.getNotifications()) notice.close();
}

self.addEventListener("message", (event) => {
  const { type, paths, path, owner } = event.data ?? {};
  // `path`: a screen that was open when this version arrived.
  if (type === "keep") event.waitUntil(keepAll(paths ?? [path], owner));
  if (type === "forget-copies") event.waitUntil(forgetCopies());
  if (type === "forget") event.waitUntil(Promise.all([forgetCopies(), closeNotices()]));
});

/* -- Navigation --------------------------------------------------------------------------- */

/** Where a screen without signal leads; undefined when this device keeps nothing at all. */
async function offlinePage({ pathname, search }) {
  const wanted = `?de=${encodeURIComponent(pathname + search)}`;
  const area = areaOf(pathname);
  // The icon of the installed app opens the login: whoever is signed in here.
  for (const home of area ? [area] : Object.keys(AREAS)) {
    for (const path of AREAS[home]) {
      if (path === pathname || !(await kept(path))) continue;
      return Response.redirect(OFFLINE_PAGES.has(path) ? path + wanted : path);
    }
  }
  const basics = await caches.open(BASICS);
  return (await basics.match(NO_SIGNAL)) ? Response.redirect(NO_SIGNAL + wanted) : undefined;
}

/** She was told there was no signal, there is one again, and the app is taking her back. */
function comesBack({ referrer }) {
  return Boolean(referrer) && OFFLINE_PAGES.has(new URL(referrer).pathname);
}

/** The network first; without it, or if it takes too long, what this device keeps. */
async function navigate(request, url) {
  const own = await kept(url.pathname);
  // She is only brought here without signal; the page itself leaves when it comes back.
  if (own && OFFLINE_PAGES.has(url.pathname)) return own;
  const fallback = own ?? (await offlinePage(url));
  if (!fallback) return fetch(request);
  const answers = [fetch(request).catch(() => fallback)];
  if (own || !comesBack(request)) {
    const wait = own ? OWN_COPY_TIMEOUT_MS : OTHER_PAGE_TIMEOUT_MS;
    answers.push(new Promise((resolve) => setTimeout(resolve, wait, fallback)));
  }
  return Promise.race(answers);
}

async function openNoSignal(request) {
  return (await (await caches.open(BASICS)).match(NO_SIGNAL)) ?? fetch(request);
}

async function asset(request) {
  for (const name of [ASSETS, BASICS]) {
    const found = await (await caches.open(name)).match(request);
    if (found) return found;
  }
  return fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (url.pathname === NO_SIGNAL) event.respondWith(openNoSignal(request));
    else if (areaOf(url.pathname) || url.pathname === LOGIN) event.respondWith(navigate(request, url));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname === "/_next/image") {
    event.respondWith(asset(request));
  }
});

/* -- Notices of the phone (ADR-0039) ------------------------------------------------------ */

const NOTICE_ICON = "/brand/app-icon-192.png";
/** Only its shape shows, in the status bar of Android. */
const NOTICE_BADGE = "/brand/notice-badge.png";

const openWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

/** Something is always shown: a browser takes the permission away from who does not. */
async function showNotice(data) {
  let message = {};
  try {
    message = data?.json() ?? {};
  } catch {
    // Not ours: the general words below.
  }
  await self.registration.showNotification(message.title ?? "Latin Pro", {
    body: message.body ?? "Tienes una notificación nueva.",
    icon: NOTICE_ICON,
    badge: NOTICE_BADGE,
    lang: "es-CO",
    // The same notice sent twice takes the place of the first.
    tag: message.id,
    data: { url: message.url ?? LOGIN },
  });
  // The screens that are open count it.
  for (const client of await openWindows()) client.postMessage({ type: "notice" });
}

async function openNotice(url) {
  const target = new URL(url, self.location.origin);
  const href = target.origin === self.location.origin ? target.href : self.location.origin;
  const [client] = await openWindows();
  if (client) {
    try {
      const moved = await client.navigate(href);
      await (moved ?? client).focus();
      return;
    } catch {
      // A window this worker does not control cannot be moved: a new one.
    }
  }
  await self.clients.openWindow(href);
}

self.addEventListener("push", (event) => {
  event.waitUntil(showNotice(event.data));
  // A phone that gets notices but does not open the app also lets go of its old copies.
  event.waitUntil(dropExpired().catch(() => {}));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openNotice(event.notification.data?.url ?? LOGIN));
});

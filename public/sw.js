/*
 * Service worker of the app. It has two jobs: the page that opens without signal and, at the
 * end of the file, the notices of the phone (ADR-0039).
 *
 * Without signal (ADR-0027): keeps the last "Asistencia" page of the coach or
 * the admin, with the files it needs, so it opens without signal. Everything else goes to
 * the network untouched.
 *
 * The page asks to be kept ("keep") when it loads and after each sync. It holds names of
 * athletes, so it is deleted as soon as the server answers that there is no session, and
 * the login page deletes it too ("forget").
 */

const PAGES = "latinpro-pages-v1";
const ASSETS = "latinpro-assets-v1";

/** Role home → its attendance page, the one that opens without signal. */
const KEPT_PAGES = { "/entrenador": "/entrenador/asistencia", "/admin": "/admin/asistencia" };
const KEPT = new Set(Object.values(KEPT_PAGES));
const LOGIN = "/login";

/** With a kept copy at hand, a slow network counts as no network. */
const NAVIGATION_TIMEOUT_MS = 5000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith("latinpro-") && name !== PAGES && name !== ASSETS);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

/** Scripts, styles, fonts and optimized images named in the HTML of a page. */
function assetsOf(html) {
  const found = html.replaceAll("&amp;", "&").match(/\/_next\/(?:static\/|image\?)[^"'\\\s,<>)]+/g) ?? [];
  return [...new Set(found)];
}

async function keep(path) {
  if (!KEPT.has(path)) return;
  let response;
  try {
    response = await fetch(path, { credentials: "same-origin", cache: "no-store", headers: { Accept: "text/html" } });
  } catch {
    return; // No signal: the copy it has stays.
  }
  const pages = await caches.open(PAGES);
  if (response.redirected || response.status === 401 || response.status === 403) {
    await pages.delete(path);
    return;
  }
  if (!response.ok) return;

  const copy = response.clone();
  const urls = assetsOf(await response.text());
  const assets = await caches.open(ASSETS);
  await Promise.all(
    urls.map(async (url) => {
      if (await assets.match(url)) return;
      const asset = await fetch(url).catch(() => null);
      if (asset?.ok) await assets.put(url, asset);
    }),
  );
  await pages.put(path, copy);
  await dropUnusedAssets(pages, assets);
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

async function closeNotices() {
  for (const notice of await self.registration.getNotifications()) notice.close();
}

async function forget() {
  await Promise.all([caches.delete(PAGES), caches.delete(ASSETS), closeNotices()]);
}

self.addEventListener("message", (event) => {
  if (event.data?.type === "keep") event.waitUntil(keep(event.data.path));
  if (event.data?.type === "forget") event.waitUntil(forget());
});

/** The network first; without it, or if it takes too long, the kept copy. */
async function navigate(request, path) {
  const kept = await (await caches.open(PAGES)).match(path);
  if (!kept) return fetch(request);
  const timeout = new Promise((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS, kept));
  return Promise.race([fetch(request).catch(() => kept), timeout]);
}

async function navigateHome(request, keptPath) {
  try {
    return await fetch(request);
  } catch (error) {
    if (await (await caches.open(PAGES)).match(keptPath)) return Response.redirect(keptPath);
    throw error;
  }
}

/** The icon of the installed app opens the login: without signal, the page she keeps. */
async function navigateLogin(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const pages = await caches.open(PAGES);
    for (const path of KEPT) if (await pages.match(path)) return Response.redirect(path);
    throw error;
  }
}

async function asset(request) {
  return (await (await caches.open(ASSETS)).match(request)) ?? fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (KEPT.has(url.pathname)) event.respondWith(navigate(request, url.pathname));
    else if (KEPT_PAGES[url.pathname]) event.respondWith(navigateHome(request, KEPT_PAGES[url.pathname]));
    else if (url.pathname === LOGIN) event.respondWith(navigateLogin(request));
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

self.addEventListener("push", (event) => event.waitUntil(showNotice(event.data)));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openNotice(event.notification.data?.url ?? LOGIN));
});

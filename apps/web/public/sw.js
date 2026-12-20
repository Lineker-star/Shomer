/* Shomer service worker — app shell + static assets ONLY (SPEC 9.12).
 * It never caches API responses, Supabase calls, playback tokens or video segments:
 * only same-origin GET requests for /_next/static, /icons and the per-locale offline page. */
const VERSION = "v1";
const STATIC_CACHE = `shomer-static-${VERSION}`;
const OFFLINE_CACHE = `shomer-offline-${VERSION}`;
const LOCALES = ["en", "fr", "ar", "es", "pt", "de", "ru", "zh-Hans", "zh-Hant", "sw", "hi", "it"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => Promise.allSettled(LOCALES.map((l) => cache.add(`/${l}/offline`)))),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => ![STATIC_CACHE, OFFLINE_CACHE].includes(k))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (isStaticAsset(url)) {
    // Immutable, content-hashed assets: cache first.
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    // Pages are always fetched from the network (they can contain private data); offline shows the offline page.
    event.respondWith(
      fetch(req).catch(async () => {
        const locale =
          LOCALES.find((l) => url.pathname === `/${l}` || url.pathname.startsWith(`/${l}/`)) ||
          "en";
        return (
          (await caches.match(`/${locale}/offline`)) ||
          (await caches.match("/en/offline")) ||
          Response.error()
        );
      }),
    );
  }
});

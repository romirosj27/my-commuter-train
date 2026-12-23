// Lets the app open without signal. Live data is never cached here: the page keeps its own
// timestamped copy, so old times are always labelled as old.
const PAGES = ["/", "/trips"];
const CACHE = "shell-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PAGES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const save = async (request, response) => {
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate" && PAGES.includes(url.pathname)) {
    event.respondWith(fetch(request).then((r) => save(url.pathname, r)).catch(() => caches.match(url.pathname)));
  } else if (url.pathname.startsWith("/_next/static/")) {
    // These filenames change whenever their contents do.
    event.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((r) => save(request, r))),
    );
  }
});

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

self.addEventListener("push", (event) => {
  // iPhones withdraw permission from apps that receive a push and show nothing.
  let message = { title: "My Commuter Train", body: "There's news about your train." };
  try {
    message = event.data.json();
  } catch {
    // Keep the general message.
  }
  event.waitUntil(
    self.registration.showNotification(message.title, { body: message.body, icon: "/icon-192-v2.png" }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async ([open]) => {
      if (!open) return self.clients.openWindow("/");
      await open.focus();
      return open.navigate("/").catch(() => {});
    }),
  );
});

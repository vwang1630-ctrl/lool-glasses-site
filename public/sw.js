// Minimal service worker — only here to satisfy Chrome's PWA install criteria
// (an installable PWA must have a registered SW with a fetch handler). No
// caching yet; everything passes through to the network as if the SW weren't
// there. If we add offline support later, this is the place to grow it.
//
// Versioned filename via SW_VERSION below — bump when shipping behavior
// changes to force browsers to fetch the new file.
const SW_VERSION = "1";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // No-op: let the request go to the network normally. The presence of this
  // handler is what tells the browser the page is offline-capable enough to
  // be installable.
  void event;
  void SW_VERSION;
});

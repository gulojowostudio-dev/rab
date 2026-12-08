import {createHash} from "node:crypto";
import {defineConfig, type Plugin} from "vite";
import react from "@vitejs/plugin-react";

function offline(): Plugin {
  return {
    name: "rabgo-offline",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const files = [...Object.keys(bundle), "manifest.webmanifest", "icon-192.png", "icon-512.png"].sort();
        const hash = createHash("sha256").update(JSON.stringify(files));
        for (const file of Object.values(bundle)) hash.update(file.type === "chunk" ? file.code : file.source);
        this.emitFile({
          type: "asset", fileName: "sw.js",
          source: `
const prefix = "rabgo:" + self.registration.scope + ":";
const cacheName = prefix + ${JSON.stringify(hash.digest("hex").slice(0, 16))};
const urls = ${JSON.stringify(files)}.map(file => new URL(file, self.registration.scope).href);
const index = new URL("index.html", self.registration.scope).href;
self.addEventListener("install", event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(urls.map(url => new Request(url, {cache: "reload"})))
  ));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const {request} = event;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(index))));
  } else if (urls.includes(request.url)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(hit => hit || fetch(request)));
  }
});
`,
        });
      },
    },
  };
}
export default defineConfig({plugins: [react(), offline()]});

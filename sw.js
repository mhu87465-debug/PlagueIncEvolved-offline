/* Offline cache: cache-first for everything under this folder. */
const CACHE = "plague-inc-v1-3719aa6c";
const SCOPE = self.registration.scope;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);

async function fromCache(req) {
  const cache = await caches.open(CACHE);
  const url = req.url.split("#")[0];
  let hit = await cache.match(url, { ignoreSearch: true });
  if (!hit) {
    const net = await fetch(url); // Range requests are answered from a full copy, so fetch whole file
    if (net.ok && net.status === 200) cache.put(url, net.clone());
    hit = net;
  }
  const range = req.headers.get("range");
  if (!range || hit.status !== 200) return hit;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const buf = await hit.arrayBuffer();
  const start = m[1] ? +m[1] : Math.max(0, buf.byteLength - +m[2]);
  const end = m[1] && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": hit.headers.get("Content-Type") || "application/octet-stream",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1)
    }
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(SCOPE)) return;
  e.respondWith(
    fromCache(req).catch(() => fetch(req))
  );
});

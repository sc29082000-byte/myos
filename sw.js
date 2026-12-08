// network first, cached copy when offline
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then(r => {
      const copy = r.clone();
      caches.open("myos").then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request))
  );
});

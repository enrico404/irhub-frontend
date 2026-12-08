// The phone app keeps the last page it opened and ignores Cache-Control.
// A navigation Request also refuses a new cache mode, so the saved page kept
// winning. Ask for the address as a new request, then reopen on a new address.
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(() =>
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) =>
        Promise.all(
          clients.map((client) => {
            if (typeof client.navigate !== 'function') return undefined
            const url = new URL(client.url)
            if (url.searchParams.has('app')) return undefined
            url.searchParams.set('app', String(Date.now()))
            return client.navigate(url.toString()).catch(() => undefined)
          }),
        ),
      ),
    ),
  )
})

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  if (!url.searchParams.has('app')) {
    url.searchParams.set('app', String(Date.now()))
    event.respondWith(
      new Response(null, {
        status: 302,
        headers: { Location: url.href, 'Cache-Control': 'no-store' },
      }),
    )
    return
  }
  event.respondWith(
    fetch(url.href, { cache: 'reload', credentials: 'same-origin', redirect: 'follow' }).catch(() =>
      fetch(event.request),
    ),
  )
})

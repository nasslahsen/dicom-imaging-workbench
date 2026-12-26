// Answers /api/ requests from the page that makes them: images and data keep their normal
// addresses, but no request leaves the browser. See src/browser/start.ts.
addEventListener('install', () => self.skipWaiting())
addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
addEventListener('message', (event) => {
  // After a forced reload the page starts without a service worker, and asks to be taken back.
  if (event.data === 'claim') event.waitUntil(self.clients.claim())
})

async function answer({ request, clientId }) {
  const client = await self.clients.get(clientId)
  if (!client) return new Response('the page is closed', { status: 503 })
  const url = new URL(request.url)
  const body = request.method === 'POST' ? await request.arrayBuffer() : null
  const { port1, port2 } = new MessageChannel()
  request.signal.addEventListener('abort', () => port1.postMessage('abort'))
  return new Promise((resolve) => {
    port1.onmessage = ({ data }) => {
      port1.close()
      const { status, type, body } = data
      resolve(
        new Response(status === 204 ? null : body, {
          status,
          headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
        })
      )
    }
    client.postMessage(
      {
        method: request.method,
        target: url.pathname + url.search,
        type: request.headers.get('Content-Type') ?? '',
        body,
      },
      [port2, ...(body ? [body] : [])]
    )
  })
}

addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (url.origin === location.origin && url.pathname.startsWith('/api/') && event.clientId) {
    event.respondWith(answer(event))
  }
})

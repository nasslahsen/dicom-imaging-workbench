/**
 * The version without a server (`vite build --mode browser`): a service worker hands every
 * /api/ request back to this page, which answers it from the recorded first screens or from
 * Python running in a worker.
 */
import type { ApiRequest, ApiResponse, EngineFiles, FromEngine, ToEngine } from './protocol'
import { useEngine } from './status'

/** Longest wait for the service worker, in milliseconds. Its file is only 2 kB. */
const START_LIMIT = 15_000

let engine: Worker | null = null
let files: EngineFiles
let recorded: Record<string, { file: string; type: string }>
let uploads = false
let count = 0
const waiting = new Map<number, (r: ApiResponse) => void>()

const failure = (detail: string): ApiResponse => ({
  status: 503,
  type: 'application/json',
  body: new TextEncoder().encode(JSON.stringify({ detail })).buffer as ArrayBuffer,
})

function receive({ data }: MessageEvent<FromEngine>) {
  if (data.kind === 'response') {
    waiting.get(data.id)?.(data.response)
    waiting.delete(data.id)
  } else if (data.kind === 'progress') {
    if (!data.scan) useEngine.setState({ progress: data.done })
    else useEngine.setState({ scan: { id: data.scan, progress: data.done } })
  } else if (data.kind === 'ready') {
    useEngine.setState({ phase: 'ready' })
  } else {
    useEngine.setState({ phase: 'failed', reason: data.reason })
    waiting.forEach((answer) => answer(failure(data.reason)))
    waiting.clear()
  }
}

function send(message: ToEngine, transfer: Transferable[] = []) {
  if (!engine) {
    engine = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
    engine.onmessage = receive
    engine.postMessage({ kind: 'start', files } satisfies ToEngine)
    useEngine.setState({ phase: 'starting' })
  }
  engine.postMessage(message, transfer)
}

/** Starts Python ahead of the first request that needs it. */
export const warm = () => send({ kind: 'abort', id: -1 })

/** Loads a scan before the first request that needs its voxels: the header is the cheapest one. */
export function fetchScan(study: string) {
  const id = ++count
  waiting.set(id, () => useEngine.setState({ scan: null }))
  const target = `/api/studies/${study}/tags`
  send({ kind: 'request', id, request: { method: 'GET', target, type: '', body: null } })
}

async function respond(request: ApiRequest, port: MessagePort): Promise<ApiResponse> {
  const text =
    request.body && request.type.startsWith('application/json')
      ? new TextDecoder().decode(request.body)
      : ''
  const known = recorded[`${request.method} ${request.target} ${text}`]
  if (known && !(uploads && request.target === '/api/studies')) {
    const file = await fetch(`/recorded/${known.file}`)
    if (file.ok) return { status: 200, type: known.type, body: await file.arrayBuffer() }
  }
  const { phase, reason } = useEngine.getState()
  if (phase === 'failed') return failure(reason ?? '')
  if (request.method === 'POST' && request.target === '/api/studies') uploads = true
  const id = ++count
  return new Promise((resolve) => {
    waiting.set(id, (response) => {
      if (useEngine.getState().scan) useEngine.setState({ scan: null })
      resolve(response)
    })
    port.onmessage = ({ data }) => {
      if (data !== 'abort' || !waiting.delete(id)) return
      send({ kind: 'abort', id })
    }
    send({ kind: 'request', id, request }, request.body ? [request.body] : [])
  })
}

async function control(): Promise<void> {
  if (!('serviceWorker' in navigator)) throw new Error('service workers are not available')
  const container = navigator.serviceWorker
  container.addEventListener('message', async ({ data, ports }: MessageEvent<ApiRequest>) => {
    const response = await respond(data, ports[0])
    ports[0].postMessage(response, [response.body])
  })
  container.startMessages()
  const taken = new Promise<void>((resolve) =>
    container.addEventListener('controllerchange', () => resolve(), { once: true })
  )
  await container.register('/sw.js')
  const { active } = await container.ready
  if (container.controller) return
  active?.postMessage('claim')
  await taken
}

export async function start(): Promise<void> {
  const [engineFiles, index] = await Promise.all(
    ['/engine.json', '/recorded/index.json'].map(async (u) => (await fetch(u)).json())
  )
  files = engineFiles
  recorded = index
  // Some browsers never answer instead of refusing: give up, so the page can say so.
  let timer = 0
  const late = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () => reject(new Error('the service worker did not start')),
      START_LIMIT
    )
  })
  await Promise.race([control(), late]).finally(() => clearTimeout(timer))
}

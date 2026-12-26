/** Runs the Python API (backend/app) with Pyodide, one request at a time. */
import type { ApiRequest, ApiResponse, EngineFiles, FromEngine, ToEngine } from './protocol'

interface PyProxy {
  (...args: unknown[]): unknown
  toJs(options?: object): unknown
  destroy(): void
}
interface Pyodide {
  loadPackage(names: string[], options?: object): Promise<unknown>
  unpackArchive(data: ArrayBuffer, format: string, options?: object): void
  runPythonAsync(code: string): Promise<unknown>
  pyimport(name: string): Record<string, PyProxy>
  FS: { mkdirTree(path: string): void; writeFile(path: string, data: Uint8Array | string): void }
}

const post = (message: FromEngine, transfer: Transferable[] = []) =>
  self.postMessage(message, { transfer })

const PYTHON = `${self.location.origin}/python/`
const network = self.fetch.bind(self)

/** Downloads files side by side and reports the fraction received. */
async function download(
  files: { url: string; size: number }[],
  progress: (done: number) => void
): Promise<ArrayBuffer[]> {
  const total = files.reduce((sum, f) => sum + f.size, 0)
  let received = 0
  return Promise.all(
    files.map(async ({ url }) => {
      const response = await network(url)
      if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`)
      const chunks: Uint8Array[] = []
      const reader = response.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.length
        progress(Math.min(1, received / total))
      }
      return new Blob(chunks as BlobPart[]).arrayBuffer()
    })
  )
}

let python: Pyodide
let api: { app: PyProxy; module: Record<string, PyProxy> }
let files: EngineFiles
let later: Promise<unknown>

async function start(manifest: EngineFiles) {
  files = manifest
  const { runtime, core } = files.python
  const wanted = [...runtime, ...core].map((f) => ({ url: PYTHON + f.file, size: f.size }))
  const data = await download(wanted, (done) => post({ kind: 'progress', done }))
  // Pyodide fetches its files itself: hand it the ones already here.
  const here = new Map(wanted.map((f, i) => [f.url, data[i]]))
  self.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    const found = here.get(url)
    if (!found) return network(input, init)
    here.delete(url)
    const type = url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
    return new Response(found, { headers: { 'Content-Type': type } })
  }
  const app = here.get(`${PYTHON}app.zip`)!
  const { loadPyodide } = (await import(/* @vite-ignore */ `${PYTHON}pyodide.mjs`)) as {
    loadPyodide(options: object): Promise<Pyodide>
  }
  python = await loadPyodide({
    indexURL: PYTHON,
    env: {
      HOME: '/home/pyodide',
      WORKBENCH_SAMPLES_DIR: '/data',
      WORKBENCH_DATA_DIR: '/home/pyodide',
      WORKBENCH_VOLUME_CACHE_SIZE: '3',
      WORKBENCH_RESULT_CACHE_SIZE: '24',
    },
  })
  const silent = { messageCallback: () => {} }
  await python.loadPackage(
    core.map((f) => PYTHON + f.file),
    silent
  )
  python.unpackArchive(app, 'zip', { extractDir: '/home/pyodide' })
  here.delete(`${PYTHON}app.zip`)
  python.FS.mkdirTree('/data')
  const [manifestJson, studies] = await Promise.all(
    ['/scans/manifest.json', '/recorded/studies.json'].map(async (u) => (await network(u)).text())
  )
  python.FS.writeFile('/data/manifest.json', manifestJson)
  const module = python.pyimport('app.browser')
  module.preload(studies)
  api = { app: module.create() as PyProxy, module }
  later = python.loadPackage(
    files.python.later.map((f) => PYTHON + f.file),
    silent
  )
  later.catch(() => {}) // reported by the request that needs it
}

async function addScan(id: string) {
  const { parts, version } = files.scans[id]
  const data = await download(
    parts.map((size, i) => ({ url: `/scans/${id}-${version}-${i}.bin`, size })),
    (done) => post({ kind: 'progress', done, scan: id })
  )
  const raw = await new Response(
    new Blob(data).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()
  python.FS.writeFile('/tmp/pack', new Uint8Array(raw))
  await python.runPythonAsync(`
from pathlib import Path
from app import browser
pack = Path("/tmp/pack")
data = pack.read_bytes()
pack.unlink()
browser.add_sample("${id}", data)
del data`)
}

const NEEDS_VOXELS =
  /^\/api\/studies\/([a-z0-9-]+)\/(slices|planes|projections|surface|volume|tags)/

async function answer({ method, target, type, body }: ApiRequest): Promise<ApiResponse> {
  const id = NEEDS_VOXELS.exec(target)?.[1]
  if (id && files.scans[id] && api.module.is_missing(id)) await addScan(id)
  if (/\/(surface|region)(\?|$)/.test(target)) await later
  const reply = (await api.module.call(
    api.app,
    method,
    target,
    type,
    new Uint8Array(body ?? new ArrayBuffer(0))
  )) as PyProxy
  const [status, kind, bytes] = reply.toJs() as [number, string, Uint8Array]
  reply.destroy()
  const copy = bytes.slice()
  return { status, type: kind, body: copy.buffer as ArrayBuffer }
}

const queue: { id: number; request: ApiRequest }[] = []
let running = true // until Python has started

async function run() {
  if (running) return
  running = true
  for (let next = queue.shift(); next; next = queue.shift()) {
    let response: ApiResponse
    try {
      response = await answer(next.request)
    } catch (e) {
      const detail = JSON.stringify({ detail: String(e).trim().split('\n').pop() })
      response = {
        status: 500,
        type: 'application/json',
        body: new TextEncoder().encode(detail).buffer as ArrayBuffer,
      }
    }
    post({ kind: 'response', id: next.id, response }, [response.body])
    await new Promise((resolve) => setTimeout(resolve)) // lets cancellations in
  }
  running = false
}

self.onmessage = async ({ data }: MessageEvent<ToEngine>) => {
  if (data.kind === 'start') {
    try {
      await start(data.files)
      post({ kind: 'ready' })
      running = false
      run()
    } catch (e) {
      post({ kind: 'failed', reason: String(e) })
    }
  } else if (data.kind === 'request') {
    queue.push(data)
    run()
  } else {
    const at = queue.findIndex((q) => q.id === data.id)
    if (at >= 0) queue.splice(at, 1)
  }
}

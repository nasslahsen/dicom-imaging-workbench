// Records the answers of the API that the first screens ask for, for the version without a server.
//
//   node scripts/record.mjs <base-url> <output-dir>
//
// Run by backend/scripts/make_browser.py.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [BASE, OUT] = process.argv.slice(2)
if (!BASE || !OUT) {
  console.error('usage: node scripts/record.mjs <base-url> <output-dir>')
  process.exit(2)
}
await mkdir(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()

const index = {}
const pending = new Set()
page.on('response', (response) => {
  const request = response.request()
  const url = new URL(response.url())
  if (!url.pathname.startsWith('/api/') || !response.ok()) return
  const key = `${request.method()} ${url.pathname}${url.search} ${request.postData() ?? ''}`
  if (index[key]) return
  const type = response.headers()['content-type'] ?? ''
  const extension = type.startsWith('image/png') ? 'png' : 'json'
  const name = url.pathname === '/api/studies' ? 'studies' : String(Object.keys(index).length)
  const file = `${name}.${extension}`
  index[key] = { file, type }
  const saved = response.body().then(
    (body) => writeFile(join(OUT, file), body),
    () => delete index[key] // the page moved on before the answer was complete
  )
  pending.add(saved)
})

const settle = async () => {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
}

await page.goto(BASE + '/')
await settle()
await page.evaluate(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += 400) {
    window.scrollTo(0, y)
    await new Promise((done) => setTimeout(done, 100))
  }
})
for (const family of await page.locator('figure').getByRole('button').all()) {
  await family.click({ timeout: 2000 }).catch(() => {}) // the tools of the miniature do nothing
  await settle()
}
const studies = await (await fetch(`${BASE}/api/studies`)).json()
for (const { id } of studies) {
  await page.goto(`${BASE}/workspace?study=${id}`)
  await settle()
}
await Promise.all(pending)
await writeFile(join(OUT, 'index.json'), JSON.stringify(index))
await browser.close()
console.log(`recorded ${Object.keys(index).length} answers`)

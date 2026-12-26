// Pictures of the 3-D view for the home page, taken from the running app.
//
//   node scripts/renders.mjs <base-url>
//
// Set CHROME_PATH to use an installed Chromium instead of `npx playwright install chromium`.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [BASE = 'http://localhost:8000'] = process.argv.slice(2)
const OUT = join(import.meta.dirname, '..', 'public', 'renders')

/** Series, preset and side to look from. */
const SCENES = [
  ['mr-brain-7t', 'Brain only', 'Corner'],
  ['ct-heart', 'Vessels', 'Front'],
  ['ct-chest', 'Lungs', 'Front'],
  ['ct-legs', 'Vessels', 'Front'],
]

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})
const context = await browser.newContext({ locale: 'en-US' })
await mkdir(OUT, { recursive: true })
for (const [study, preset, side] of SCENES) {
  const page = await context.newPage()
  // The panels and bars around the stage leave it about 800 × 1000.
  await page.setViewportSize({ width: 1324, height: 1175 })
  await page.goto(`${BASE}/workspace?view=surface&study=${study}`)
  await page.locator('[data-testid=stage][data-ready=true]').waitFor({ timeout: 90_000 })
  await page.getByRole('radio', { name: preset, exact: true }).click()
  await page.getByRole('button', { name: side, exact: true }).click()
  await page.waitForTimeout(600)
  await page.locator('[data-testid=stage][data-sharp=true]').waitFor({ timeout: 90_000 })
  const url = await page
    .locator('[data-testid=stage] canvas')
    .evaluate((canvas) => canvas.toDataURL('image/webp', 0.88))
  await writeFile(join(OUT, `${study}.webp`), Buffer.from(url.split(',')[1], 'base64'))
  console.log('wrote', `${study}.webp`)
  await page.close()
}
await browser.close()

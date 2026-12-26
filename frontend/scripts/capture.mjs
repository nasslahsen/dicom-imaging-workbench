// Screenshots and demo-GIF frames for the README, taken from the running app.
//
//   node scripts/capture.mjs <base-url> <images-dir> <frames-dir>
//
// Run through `make images`, which starts a server on the bundled data first.
// Set CHROME_PATH to use an installed Chromium instead of `npx playwright install chromium`.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [BASE, IMAGES, FRAMES] = process.argv.slice(2)
if (!BASE || !IMAGES || !FRAMES) {
  console.error('usage: node scripts/capture.mjs <base-url> <images-dir> <frames-dir>')
  process.exit(2)
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
})

const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }

async function open(options, locale = 'en-US') {
  const context = await browser.newContext({ ...options, locale })
  const page = await context.newPage()
  page.on('pageerror', (e) => {
    throw e
  })
  return page
}

/** Waits until no request is in flight, then lets React paint. */
async function settle(page, ms = 400) {
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(ms)
}

const category = (page, name) =>
  page.locator('button[aria-expanded]').and(page.getByRole('button', { name, exact: true }))
const button = (page, name) => page.getByRole('button', { name, exact: true }).first()

/** Clicks the slice at a fraction of its width and height. */
async function clickImage(page, x, y) {
  const box = await page.locator('img[alt="Before"]').boundingBox()
  await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
}

/** Waits for the 3-D picture at full resolution. */
async function rendered(page) {
  await page.locator('[data-testid=stage][data-ready=true]').waitFor({ timeout: 60_000 })
  await page.waitForTimeout(400)
  await page.locator('[data-testid=stage][data-sharp=true]').waitFor({ timeout: 60_000 })
}

async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: join(IMAGES, `${name}.png`), fullPage })
  console.log('wrote', `${name}.png`)
}

// ── Feature screenshots ─────────────────────────────────────────────────────

async function screenshots() {
  const page = await open(DESKTOP)
  const go = async (path) => {
    await page.goto(BASE + path)
    await settle(page, 800)
  }

  await go('/')
  await shot(page, 'ui-home')

  await go('/workspace?study=mr-brain-7t')
  await category(page, 'Spatial filtering').click()
  await button(page, 'Bilateral').click()
  await settle(page)
  await button(page, 'New layer on top').click()
  await category(page, 'Edges').click()
  await button(page, 'Canny').click()
  await settle(page, 800)
  await shot(page, 'ui-layers')
  await page.getByRole('menuitem', { name: 'Filter', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Contrast' }).hover()
  await page.waitForTimeout(300)
  await shot(page, 'ui-menu')

  await go('/workspace?study=mr-brain-7t')
  await button(page, 'Select tissue').click()
  await clickImage(page, 0.35, 0.5)
  await settle(page, 600)
  await shot(page, 'ui-selection')

  await go('/workspace?study=ct-chest&category=threshold')
  await page.getByRole('tab', { name: 'Display' }).click()
  await button(page, 'Soft tissue').click()
  await page.getByRole('tab', { name: 'Adjustments' }).click()
  await button(page, 'Otsu').click()
  await settle(page, 800)
  await shot(page, 'ui-segmentation')

  await page.getByRole('menuitem', { name: 'File', exact: true }).click()
  await page.getByRole('menuitem', { name: 'DICOM header' }).click()
  await settle(page)
  await page.getByPlaceholder('Search keyword, tag or value').fill('Patient')
  await page.waitForTimeout(300)
  await shot(page, 'ui-dicom-header')
  await page.keyboard.press('Escape')

  await go('/workspace?study=mr-brain-7t&view=mpr')
  await shot(page, 'ui-three-views')
  await go('/workspace?study=mr-spine')
  await shot(page, 'ui-spine')
  await go('/workspace?study=ct-body&view=projection')
  await shot(page, 'ui-projection')

  for (const [study, name] of [
    ['mr-brain-7t', 'ui-3d-brain'],
    ['ct-heart', 'ui-3d-heart'],
    ['ct-legs', 'ui-3d-legs'],
  ]) {
    await go(`/workspace?study=${study}&view=surface`)
    await rendered(page)
    await shot(page, name)
  }

  await go('/workspace?study=xr-knee')
  const knee = await page.locator('img[alt="Before"]').boundingBox()
  const at = (x, y) => [knee.x + knee.width * x, knee.y + knee.height * y]
  await page.keyboard.press('r')
  await page.mouse.move(...at(0.435, 0.612))
  await page.mouse.down()
  await page.mouse.move(...at(0.703, 0.612), { steps: 6 })
  await page.mouse.up()
  await page.keyboard.press('a')
  await page.mouse.move(...at(0.535, 0.05))
  await page.mouse.down()
  await page.mouse.move(...at(0.583, 0.545), { steps: 6 })
  await page.mouse.up()
  await page.mouse.move(...at(0.59, 0.97), { steps: 4 })
  await page.mouse.click(...at(0.59, 0.97))
  await settle(page)
  await shot(page, 'ui-measure')

  // Link preview: the layers screenshot on the colours of the home page, 1280 × 640.
  const editor = (await readFile(join(IMAGES, 'ui-layers.png'))).toString('base64')
  await page.setViewportSize({ width: 1280, height: 640 })
  await go('/')
  await page.evaluate((png) => {
    const colours = getComputedStyle(document.querySelector('figure > div')).background
    document.body.innerHTML = `
      <div style="position:fixed;inset:0;background:${colours.replaceAll('"', "'")}">
        <h1 style="position:absolute;left:64px;top:44px;color:#fff;font-size:60px;font-weight:800;
          letter-spacing:-.03em">DICOM Workbench</h1>
        <img src="data:image/png;base64,${png}" style="position:absolute;left:64px;top:140px;
          width:1152px;border-radius:12px;box-shadow:0 30px 80px rgb(20 0 60 / .5)">
      </div>`
  }, editor)
  await page.waitForTimeout(500)
  await shot(page, 'social-preview')
  await page.context().close()
}

// ── Demo: home, brain MRI, selection, masked layer, three views, 3-D, X-ray ─────────────

/** A visible pointer, since headless screenshots do not include the system cursor. */
const CURSOR = `
addEventListener('DOMContentLoaded', () => {
  const dot = document.createElement('div')
  dot.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;' +
    'margin:-11px 0 0 -11px;border-radius:50%;pointer-events:none;' +
    'background:rgba(20,98,235,.45);border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45);' +
    'transition:transform .12s'
  document.body.appendChild(dot)
  addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px' }, true)
  addEventListener('mousedown', () => { dot.style.transform = 'scale(.7)' }, true)
  addEventListener('mouseup', () => { dot.style.transform = '' }, true)
})`

async function demo() {
  // Reduced motion skips entrance animations, so frames differ only where the user acts.
  const page = await open({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  await page.addInitScript(CURSOR)

  const centre = async (locator) => {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const glide = async (x, y, steps = 18) => page.mouse.move(x, y, { steps })
  const click = async (locator) => {
    await glide(...(await centre(locator)))
    await page.waitForTimeout(250)
    await locator.click()
  }
  const drag = async ([x0, y0], [x1, y1], steps = 30) => {
    await glide(x0, y0)
    await page.mouse.down()
    await page.mouse.move(x1, y1, { steps })
    await page.mouse.up()
  }

  await page.goto(BASE + '/')
  await settle(page, 900)
  await page.mouse.move(640, 300)
  const frames = []
  let recording = true
  let paused = false
  let start = Date.now()
  const recorder = (async () => {
    while (recording) {
      if (paused) {
        await new Promise((done) => setTimeout(done, 50))
        continue
      }
      frames.push({ t: Date.now() - start, png: await page.screenshot() })
    }
  })()
  /** Software rendering is slow here, so the wait for a sharp 3-D picture is cut from the demo. */
  const sharp = async () => {
    const from = Date.now()
    paused = true
    await rendered(page)
    start += Date.now() - from
    paused = false
    await page.waitForTimeout(700)
  }
  await page.waitForTimeout(1200)
  // Sweep the live before/after handle of the product window.
  const preview = page.locator('figure .viewer').first()
  await preview.scrollIntoViewIfNeeded()
  const box = await preview.boundingBox()
  const mid = box.y + box.height / 2
  await drag([box.x + box.width * 0.5, mid], [box.x + box.width * 0.2, mid], 16)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.8, mid, { steps: 24 })
  await page.mouse.move(box.x + box.width * 0.45, mid, { steps: 16 })
  await page.mouse.up()
  for (const family of ['Edges', 'Segmentation']) {
    await click(page.locator('figure').getByRole('button', { name: family }))
    await settle(page, 900)
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  await page.waitForTimeout(600)

  await click(page.getByRole('link', { name: 'Open the brain MRI' }))
  await settle(page, 700)
  const image = await page.locator('img[alt="Before"]').boundingBox()
  const on = (x, y) => [image.x + image.width * x, image.y + image.height * y]
  await click(button(page, 'Select tissue'))
  await glide(...on(0.35, 0.5))
  await page.waitForTimeout(200)
  await page.mouse.down()
  await page.mouse.up()
  await settle(page, 1300)

  await click(button(page, 'Marquee'))
  await click(button(page, 'Ellipse'))
  await drag(on(0.52, 0.12), on(0.96, 0.9), 16)
  await settle(page, 700)
  await click(category(page, 'Edges'))
  await click(button(page, 'Canny'))
  await settle(page, 700)
  const opacity = page.getByRole('slider', { name: 'Opacity' })
  const track = await opacity.boundingBox()
  const value = Number(await opacity.inputValue())
  const [min, max] = [
    Number(await opacity.getAttribute('min')),
    Number(await opacity.getAttribute('max')),
  ]
  const at = (v) => track.x + ((v - min) / (max - min)) * track.width
  const y = track.y + track.height / 2
  await drag([at(value), y], [at(min + (max - min) * 0.5), y], 18)
  await settle(page, 900)

  await click(button(page, '3 views'))
  await settle(page, 700)
  const coronal = page.locator('img[alt="Coronal"]')
  const c = await coronal.boundingBox()
  await click(coronal)
  await drag(
    [c.x + c.width * 0.5, c.y + c.height * 0.5],
    [c.x + c.width * 0.38, c.y + c.height * 0.35],
    14
  )
  await settle(page, 700)

  await click(button(page, '3-D'))
  await sharp()
  const v = await page.locator('canvas').first().boundingBox()
  const [x, up] = [v.x + v.width / 2, v.y + v.height / 2]
  await drag([x, up], [x + v.width * 0.18, up - v.height * 0.03], 16)
  await sharp()
  await page.waitForTimeout(500)

  await click(page.locator('aside button[title^="Heart"]'))
  await settle(page, 700)
  await click(button(page, '3-D'))
  await sharp()
  await page.waitForTimeout(1000)
  await click(page.locator('aside button[title^="Knee"]'))
  await settle(page, 1200)

  recording = false
  await recorder
  await page.context().close()
  const index = []
  for (const [i, f] of frames.entries()) {
    const name = `demo-${String(i).padStart(4, '0')}.png`
    await writeFile(join(FRAMES, name), f.png)
    index.push({ file: name, t: f.t })
  }
  await writeFile(join(FRAMES, 'demo.json'), JSON.stringify(index))
  console.log(`recorded ${frames.length} demo frames over ${(index.at(-1).t / 1000).toFixed(1)} s`)
}

await mkdir(IMAGES, { recursive: true })
await mkdir(FRAMES, { recursive: true })
await screenshots()
await demo()
await browser.close()

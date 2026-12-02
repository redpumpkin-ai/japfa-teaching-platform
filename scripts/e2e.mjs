// Smoke test: drives the course like a participant. Usage:
//   npm run dev   (in another terminal)   then   node scripts/e2e.mjs [outDir]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const out = process.argv[2] ?? 'e2e-shots'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1600, height: 960 } })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
page.on('dialog', (d) => d.accept())
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` })
const t0 = Date.now()
const log = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`)

await page.goto('http://localhost:5180/')
await page.waitForTimeout(2500)
await shot('01-booting')
await page.getByText('Runtime siap').waitFor({ timeout: 240_000 })
log('runtime ready')
await page.waitForTimeout(1500)
await shot('02-ready-be01')

async function runTests(expectAll) {
  await page.getByRole('button', { name: 'Run Tests' }).first().click()
  await page.getByText('AutoTest result').waitFor()
  await page.locator('.score').waitFor({ timeout: 180_000 })
  const score = await page.locator('.score').innerText()
  log(`tests: ${score}`)
  if (expectAll !== undefined) {
    const [p, , t] = score.split(' ')
    if ((p === t) !== expectAll) throw new Error(`unexpected score ${score}`)
  }
  return score
}
async function applySolution() {
  await page.getByRole('button', { name: 'Solusi' }).click()
  await page.getByRole('dialog').waitFor()
  // Solutions are locked behind the trainer's password (SOLUTION_PASSWORD, default in .env).
  const pw = page.getByLabel('Password trainer')
  if (await pw.isVisible()) {
    await pw.fill(process.env.SOLUTION_PASSWORD ?? 'JAPFA2026')
    await page.getByRole('button', { name: 'Buka solusi' }).click()
  }
  await page.waitForTimeout(800)
  return page.getByRole('button', { name: 'Terapkan solusi' })
}

// BE-01: starter fails, solution passes
await runTests(false)
await shot('03-be01-fail')
let btn = await applySolution()
await shot('04-solution-diff')
await btn.click()
await page.waitForTimeout(1500)
await runTests(true)
await shot('05-be01-pass')

for (const next of ['TODO-D2-BE-02', 'TODO-D2-BE-03']) {
  await page.getByRole('button', { name: 'Berikutnya' }).click()
  await page.waitForTimeout(500)
  if (next === 'TODO-D2-BE-02') {
    await runTests(false)
    await shot('06-be02-fail-expanded')
  }
  btn = await applySolution()
  await btn.click()
  await page.waitForTimeout(1500)
  await runTests(true)
}
await shot('07-be03-pass')

// API Tester
await page.getByRole('button', { name: 'API Tester' }).click()
await page.waitForTimeout(3000) // API restarts after the last save
await page.locator('.col-item', { hasText: 'Login' }).click()
await page.getByRole('button', { name: 'Send' }).click()
await page.getByText('Token tersimpan').waitFor({ timeout: 20_000 })
await page.locator('.col-item', { hasText: 'List Items' }).click()
await page.getByRole('button', { name: 'Send' }).click()
await page.locator('.res-head .status').waitFor()
log('list items: ' + (await page.locator('.res-head .status').innerText()))
await shot('08-api-list')
await page.locator('.col-item', { hasText: 'Duplicate SKU' }).click()
await page.getByRole('button', { name: 'Send' }).click()
await page.waitForTimeout(1500)
log('duplicate: ' + (await page.locator('.res-head .status').innerText()))
await shot('09-api-409')

// FE-00: before/after in the webview
await page.getByRole('button', { name: 'Berikutnya' }).click()
await page.waitForTimeout(800)
await page.getByRole('button', { name: 'Webview' }).click()
const frame = page.frameLocator('iframe[title="StockFlow preview"]')
await frame.getByRole('button', { name: /sign in/i }).waitFor({ timeout: 60_000 })
await frame.getByRole('button', { name: /sign in/i }).click()
await page.waitForTimeout(3000)
await page.locator('.url input').fill('/inventory')
await page.locator('.url input').press('Enter')
await page.waitForTimeout(4000)
await shot('10-fe00-before')
btn = await applySolution()
await btn.click()
await page.waitForTimeout(4000)
await shot('11-fe00-after')
await page.getByRole('button', { name: 'Berikutnya' }).click()
btn = await applySolution()
await btn.click()
await page.waitForTimeout(4000)
await shot('12-fe01-after')
await page.getByRole('button', { name: 'Terminal' }).click()
await page.waitForTimeout(800)
await shot('13-terminal')
log('done')
await browser.close()

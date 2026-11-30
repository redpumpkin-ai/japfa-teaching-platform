import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', headless: true })
const page = await b.newPage({ viewport: { width: 1600, height: 900 } })
page.on('pageerror', (e) => console.log('[pageerror]', e.message))
await page.goto('http://localhost:5180/')
await page.getByText('Runtime siap').waitFor({ timeout: 240_000 })
await page.waitForTimeout(8000)
const r = await page.evaluate(async () => {
  const m = window.monaco
  const model = m.editor.getModels().find((x) => x.uri.path.endsWith('items.routes.ts'))
  model.setValue(model.getValue() + "\nitemsRouter.post('/', create")
  const get = await m.languages.typescript.getTypeScriptWorker()
  const w = await get(model.uri)
  const out = []
  for (let i = 0; i < 3; i++) {
    const t = performance.now()
    const res = await w.getAutoImportCompletions(model.uri.toString(), model.getValue().length)
    out.push(`${Math.round(performance.now() - t)}ms entries=${res?.entries.length} incomplete=${res?.isIncomplete} sample=${res?.entries.slice(0, 4).map((e) => e.name + '@' + e.moduleSpecifier).join(',')}`)
  }
  const t = performance.now()
  await w.getCompletionsAtPosition(model.uri.toString(), model.getValue().length)
  out.push(`builtin ${Math.round(performance.now() - t)}ms`)
  return out
})
console.log(r.join('\n'))
await b.close()

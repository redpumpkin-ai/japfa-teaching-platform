// Everything that talks to the WebContainer: boot, files, servers, tests, HTTP and the shell.
import { WebContainer, type FileSystemTree, type WebContainerProcess } from '@webcontainer/api'
import { store, setStep, type TestGroup } from '../store'
import { workspace } from './workspace'
import { storage } from './storage'
import { writeLog, clearLog, stripAnsi, type LogChannel } from './logs'

let wc: WebContainer
let apiProcess: WebContainerProcess | undefined
let webProcess: WebContainerProcess | undefined
const DB_PATH = 'backend/data/stockflow.sqlite'

// ---------------------------------------------------------------------------------------------
// Course helper scripts mounted next to the workspace (hidden from the file tree).
const HTTP_RUNNER = String.raw`
const http = require('http')
const readline = require('readline')
const out = (o) => process.stdout.write('\n@@RES@@' + JSON.stringify(o) + '@@END@@\n')
readline.createInterface({ input: process.stdin }).on('line', (line) => {
  let req
  try { req = JSON.parse(line) } catch { return }
  const started = Date.now()
  const r = http.request(
    { host: 'localhost', port: 3000, method: req.method, path: req.path, headers: req.headers },
    (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (c) => (body += c))
      res.on('end', () => out({ id: req.id, status: res.statusCode, statusText: res.statusMessage,
        headers: res.headers, body, ms: Date.now() - started }))
    },
  )
  r.setTimeout(15000, () => r.destroy(new Error('Request timeout (15s)')))
  r.on('error', (e) => out({ id: req.id, error: e.message, ms: Date.now() - started }))
  if (req.body) r.write(req.body)
  r.end()
})
console.log('http-runner ready')
`

function toTree(files: Record<string, string | Uint8Array>): FileSystemTree {
  const root: FileSystemTree = {}
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split('/')
    let node = root
    for (const dir of parts.slice(0, -1)) {
      const entry = (node[dir] ??= { directory: {} }) as { directory: FileSystemTree }
      node = entry.directory
    }
    node[parts.at(-1)!] = { file: { contents } }
  }
  return root
}

function pipe(proc: WebContainerProcess, channel: LogChannel, onChunk?: (s: string) => void) {
  proc.output.pipeTo(
    new WritableStream({
      write(chunk) {
        writeLog(channel, chunk)
        onChunk?.(chunk)
      },
    }),
  )
}

async function run(cmd: string, args: string[], channel: LogChannel, timeoutMs?: number): Promise<number> {
  writeLog(channel, `\x1b[90m$ ${cmd} ${args.join(' ')}\x1b[0m\r\n`)
  const proc = await wc.spawn(cmd, args)
  pipe(proc, channel)
  if (!timeoutMs) return proc.exit
  let timer: ReturnType<typeof setTimeout> | undefined
  const timedOut = new Promise<number>((resolve) => {
    timer = setTimeout(() => {
      proc.kill()
      resolve(TIMED_OUT)
    }, timeoutMs)
  })
  const code = await Promise.race([proc.exit, timedOut])
  clearTimeout(timer)
  return code
}
const TIMED_OUT = -999
const DB_SETUP_TIMEOUT_MS = 45_000

// ---------------------------------------------------------------------------------------------
export async function boot() {
  try {
    let t = performance.now()
    setStep('runtime', 'running')
    wc = await WebContainer.boot({ workdirName: 'stockflow' })
    const [savedFiles, savedDb] = await Promise.all([storage.loadFiles(), storage.loadDatabase()])
    store.files = { ...workspace.files, ...savedFiles }
    const mounted: Record<string, string | Uint8Array> = {
      ...store.files,
      '.course/http-runner.cjs': HTTP_RUNNER,
    }
    if (savedDb) mounted[DB_PATH] = savedDb
    await wc.mount(toTree(mounted))
    wc.on('server-ready', (port, url) => {
      if (port === 5173) {
        store.previewUrl = url
        setStep('web', 'done')
      }
      if (port === 3000) {
        store.apiUp = true
        store.api.state = 'running'
      }
    })
    wc.on('port', (port, type) => {
      if (port === 3000) {
        store.apiUp = type === 'open'
        if (type === 'open') store.api.state = 'running'
      }
    })
    setStep('runtime', 'done', t)

    t = performance.now()
    setStep('install', 'running')
    const installed = await run('npm', ['install', '--no-audit', '--no-fund'], 'setup')
    if (installed !== 0) throw new Error('npm install gagal. Lihat tab Terminal → Setup.')
    setStep('install', 'done', t)
    // IntelliSense: hand the installed type definitions to the editor (in the background).
    collectTypeLibraries().then(async (libs) => (await import('../editor/intellisense')).setTypeLibraries(libs))

    // The web app does not need the database: start it now, so edits show up in the preview
    // even while the database is still being prepared.
    setStep('web', 'running')
    const web = startWeb()

    t = performance.now()
    setStep('database', 'running')
    let seeded = await run('npm', ['run', 'db:setup'], 'setup', DB_SETUP_TIMEOUT_MS)
    if (seeded !== 0) {
      // A broken or half-saved database snapshot must not lock the participant out: start over
      // from a fresh seeded database (their code is untouched).
      writeLog(
        'setup',
        `\x1b[33m${seeded === TIMED_OUT ? 'db:setup terlalu lama' : 'db:setup gagal'}; membuat ulang database dari seed…\x1b[0m\r\n`,
      )
      seeded = await run('npm', ['run', 'db:reset'], 'setup', DB_SETUP_TIMEOUT_MS)
      if (seeded === 0) await persistDatabase()
    }
    setStep('database', seeded === 0 ? 'done' : 'error', t)

    setStep('api', 'running')
    await Promise.all([startApi(), web, startHttpRunner()])
    // The participant's own backend code may not compile yet (half-finished TODO). That must
    // not block the workspace: the API restarts by itself on the next save.
    const apiStarted = await waitFor(() => store.apiUp, 45_000).then(
      () => true,
      () => false,
    )
    setStep('api', apiStarted ? 'done' : 'error')
    await waitFor(() => !!store.previewUrl, 90_000)
    store.boot.ready = true
    // Ctrl+W out of editor habit would close the whole platform (and its runtime): ask first.
    // Edits are already saved; this only avoids rebooting the runtime by accident.
    window.addEventListener('beforeunload', (e) => {
      persistFiles()
      e.preventDefault()
      e.returnValue = ''
    })
    setInterval(persistDatabase, 15_000)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) persistDatabase()
    })
  } catch (error) {
    const running = store.boot.steps.find((s) => s.status === 'running')
    if (running) running.status = 'error'
    store.boot.error = error instanceof Error ? error.message : String(error)
  }
}

const waitFor = (cond: () => boolean, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const until = Date.now() + ms
    const tick = () =>
      cond() ? resolve() : Date.now() > until ? reject(new Error('Timeout')) : setTimeout(tick, 200)
    tick()
  })

// The participant's API is supervised by the platform instead of `tsx watch`:
//  - it restarts once the participant pauses typing (not on every half-typed keystroke);
//  - a crash is detected and its error shown in the UI; the next save starts it again;
//  - nothing the backend code does can take the course platform down with it.
let apiRun = 0
export async function startApi() {
  const run = ++apiRun
  const previous = apiProcess
  apiProcess = undefined
  if (previous) {
    previous.kill()
    await Promise.race([previous.exit, new Promise((r) => setTimeout(r, 2000))])
  }
  if (run !== apiRun) return // a newer restart superseded this one
  store.apiUp = false
  store.api.state = 'starting'
  store.api.error = ''
  store.api.where = ''
  writeLog('api', `\r\n\x1b[90m── API (re)start ${new Date().toLocaleTimeString()} ──\x1b[0m\r\n`)
  const proc = await wc.spawn('node', ['--import', 'tsx', 'src/server.ts'], { cwd: 'backend' })
  apiProcess = proc
  let output = ''
  pipe(proc, 'api', (chunk) => {
    output = (output + chunk).slice(-20_000)
  })
  proc.exit.then((code) => {
    if (apiProcess !== proc) return // killed on purpose for a restart
    apiProcess = undefined
    store.apiUp = false
    store.api.state = 'crashed'
    const { error, where } = describeCrash(output, code)
    store.api.error = error
    store.api.where = where
  })
}

function describeCrash(output: string, code: number) {
  const lines = stripAnsi(output).split(/\r?\n/)
  const error =
    lines.find((l) => /^\s*(\w*Error|Error)\b.*:/.test(l))?.trim() ??
    lines.find((l) => /error/i.test(l))?.trim() ??
    `Proses API berhenti (exit code ${code})`
  const frame = lines.find((l) => /\/backend\/src\/[^\s:)]+\.ts/.test(l))
  const where = frame?.match(/backend\/(src\/[^\s:)]+\.ts)/)?.[1] ?? ''
  return { error: error.slice(0, 300), where }
}

let restartTimer: ReturnType<typeof setTimeout> | undefined
function scheduleApiRestart() {
  if (!store.boot.ready && store.api.state === 'starting') return
  clearTimeout(restartTimer)
  restartTimer = setTimeout(() => startApi(), 900)
}
const affectsApi = (path: string) =>
  path.startsWith('backend/src/') || path === 'backend/.env' || path.startsWith('backend/database/')
async function startWeb() {
  webProcess?.kill()
  webProcess = await wc.spawn('npm', ['run', 'dev', '-w', 'frontend'])
  pipe(webProcess, 'web')
}

// ---------------------------------------------------------------------------------------------
// Type definitions for the editor (same versions the participant's code runs against).
const TYPE_SOURCES = [
  'node_modules/@types',
  'node_modules/axios',
  'node_modules/vue',
  'node_modules/@vue/runtime-core',
  'node_modules/@vue/runtime-dom',
  'node_modules/@vue/reactivity',
  'node_modules/@vue/shared',
  'node_modules/pinia',
  'node_modules/vue-router',
  'node_modules/vitest',
  'node_modules/@vitest',
  'node_modules/vite/client.d.ts',
  'node_modules/vite/types',
  'node_modules/vite/package.json',
  'node_modules/bcryptjs',
  'node_modules/@vue/test-utils',
]
const isTypeFile = (name: string) => /\.d\.(m|c)?ts$/.test(name) || name === 'package.json'

async function collectTypeLibraries(): Promise<Record<string, string>> {
  const libs: Record<string, string> = {}
  async function walk(path: string) {
    let entries
    try {
      entries = await wc.fs.readdir(path, { withFileTypes: true })
    } catch {
      // a file, not a directory
      if (isTypeFile(path.split('/').pop()!)) libs[path] = await wc.fs.readFile(path, 'utf-8')
      return
    }
    await Promise.all(
      entries.map(async (e) => {
        const child = `${path}/${e.name}`
        if (e.isDirectory()) return walk(child)
        if (isTypeFile(e.name)) libs[child] = await wc.fs.readFile(child, 'utf-8')
      }),
    )
  }
  await Promise.all(TYPE_SOURCES.map(walk))
  return libs
}

// ---------------------------------------------------------------------------------------------
// Files
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>()
let persistFilesTimer: ReturnType<typeof setTimeout> | undefined

export function updateFile(path: string, content: string) {
  store.files[path] = content
  clearTimeout(pendingSaves.get(path))
  pendingSaves.set(
    path,
    setTimeout(() => {
      pendingSaves.delete(path)
      wc?.fs.writeFile(path, content).then(() => affectsApi(path) && wc && scheduleApiRestart())
    }, 350),
  )
  clearTimeout(persistFilesTimer)
  persistFilesTimer = setTimeout(persistFiles, 800)
}

export async function flushFiles() {
  const writes = [...pendingSaves.keys()].map((path) => {
    clearTimeout(pendingSaves.get(path))
    pendingSaves.delete(path)
    return wc.fs.writeFile(path, store.files[path] ?? '').then(() => affectsApi(path) && scheduleApiRestart())
  })
  await Promise.all(writes)
}

/** Ctrl+S: write pending edits to the runtime and the browser right away (normally ~1s later). */
export async function saveNow() {
  clearTimeout(persistFilesTimer)
  await persistFiles()
  if (wc) await flushFiles()
}

function persistFiles() {
  const changed: Record<string, string> = {}
  for (const [path, content] of Object.entries(store.files))
    if (workspace.files[path] !== content) changed[path] = content
  return storage.saveFiles(changed)
}

export const isModified = (path: string) => store.files[path] !== workspace.files[path]

// ---------------------------------------------------------------------------------------------
// Database
const SQLITE_HEADER = 'SQLite format 3\0'
export async function persistDatabase() {
  try {
    const bytes = await wc.fs.readFile(DB_PATH)
    // Skip a file caught mid-write: only a complete SQLite image is worth restoring next visit.
    const header = new TextDecoder().decode(bytes.subarray(0, 16))
    if (header !== SQLITE_HEADER || bytes.length < 512 || bytes.length % 512) return
    await storage.saveDatabase(bytes)
  } catch {
    /* database not created yet */
  }
}

export async function resetDatabase() {
  clearLog('setup')
  const code = await run('npm', ['run', 'db:reset'], 'setup')
  await persistDatabase()
  return code === 0
}

// ---------------------------------------------------------------------------------------------
// AutoTest: run the repo's workshop test file(s) for one lesson with Vitest's JSON reporter.
type VitestJson = {
  testResults: {
    name: string
    status: string
    message?: string
    assertionResults: {
      ancestorTitles: string[]
      title: string
      status: 'passed' | 'failed' | 'skipped' | 'pending'
      duration?: number
      failureMessages?: string[]
    }[]
  }[]
}

const TEST_TIMEOUT_MS = 90_000
export async function runLessonTests(lessonId: string, workspaceName: string, pattern: string) {
  await flushFiles()
  const startedAt = performance.now()
  store.testRun = { lessonId, running: true, startedAt, groups: [], passed: 0, total: 0 }
  clearLog('tests')
  const resultFile = '.course/results.json'
  await wc.fs.rm(resultFile, { force: true })
  const exitCode = await run(
    'npx',
    [
      '-w',
      workspaceName,
      'vitest',
      'run',
      '--dir',
      'tests/workshop',
      pattern,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=../${resultFile}`,
    ],
    'tests',
    TEST_TIMEOUT_MS,
  )
  const run_ = store.testRun!
  if (exitCode === TIMED_OUT) {
    run_.loadError = `Tes dihentikan setelah ${TEST_TIMEOUT_MS / 1000} detik. Kemungkinan ada perulangan tanpa akhir atau Promise yang tidak pernah selesai di kode Anda.`
    run_.running = false
    run_.durationMs = performance.now() - startedAt
    return run_
  }
  try {
    const json = JSON.parse(await wc.fs.readFile(resultFile, 'utf-8')) as VitestJson
    const groups = new Map<string, TestGroup>()
    const loadErrors: string[] = []
    for (const file of json.testResults) {
      if (!file.assertionResults.length && file.message) loadErrors.push(stripAnsi(file.message))
      for (const a of file.assertionResults) {
        const title = a.ancestorTitles[0] ?? file.name.split('/').pop()!
        if (!groups.has(title)) groups.set(title, { title, cases: [] })
        groups.get(title)!.cases.push({
          title: [...a.ancestorTitles.slice(1), a.title].join(' › '),
          status: a.status,
          duration: a.duration ?? 0,
          failure: a.failureMessages?.length
            ? stripAnsi(a.failureMessages.join('\n')).split('\n').slice(0, 14).join('\n')
            : undefined,
        })
      }
    }
    run_.groups = [...groups.values()]
    run_.loadError = loadErrors.join('\n\n') || undefined
  } catch {
    run_.loadError =
      'Tes tidak dapat dijalankan. Kemungkinan ada syntax error di kode Anda. Lihat tab Terminal → Tests.'
  }
  const cases = run_.groups.flatMap((g) => g.cases)
  run_.total = cases.length
  run_.passed = cases.filter((c) => c.status === 'passed').length
  run_.durationMs = performance.now() - startedAt
  run_.running = false
  persistDatabase()
  return run_
}

// ---------------------------------------------------------------------------------------------
// API Tester transport: requests run inside the container against localhost:3000, exactly like
// a client on the developer's own machine (no browser CORS involved).
export type HttpResult = {
  id: number
  status?: number
  statusText?: string
  headers?: Record<string, string>
  body?: string
  error?: string
  ms: number
}
let runnerWriter: WritableStreamDefaultWriter<string> | undefined
const waiting = new Map<number, (r: HttpResult) => void>()
let runnerBuffer = ''
let nextId = 1

async function startHttpRunner() {
  const proc = await wc.spawn('node', ['.course/http-runner.cjs'])
  runnerWriter = proc.input.getWriter()
  proc.output.pipeTo(
    new WritableStream({
      write(chunk) {
        runnerBuffer += chunk
        let start: number
        while ((start = runnerBuffer.indexOf('@@RES@@')) !== -1) {
          const end = runnerBuffer.indexOf('@@END@@', start)
          if (end === -1) break
          const json = runnerBuffer.slice(start + 7, end).replace(/[\r\n]/g, '')
          runnerBuffer = runnerBuffer.slice(end + 7)
          try {
            const result = JSON.parse(json) as HttpResult
            waiting.get(result.id)?.(result)
            waiting.delete(result.id)
          } catch {
            /* ignore malformed chunk */
          }
        }
      },
    }),
  )
  proc.exit.then(() => {
    runnerWriter = undefined
    setTimeout(startHttpRunner, 500)
  })
}

export async function sendHttp(req: {
  method: string
  path: string
  headers: Record<string, string>
  body?: string
}): Promise<HttpResult> {
  if (!runnerWriter) return { id: 0, error: 'Runtime belum siap', ms: 0 }
  const id = nextId++
  const result = new Promise<HttpResult>((resolve) => waiting.set(id, resolve))
  await runnerWriter.write(JSON.stringify({ id, ...req }) + '\n')
  const r = await result
  persistDatabase()
  return r
}

// ---------------------------------------------------------------------------------------------
// Interactive shell for the Terminal tab.
export async function spawnShell(cols: number, rows: number) {
  return wc.spawn('jsh', { terminal: { cols, rows } })
}

// Builds the StockFlow workspace that every participant gets inside the WebContainer.
//   1. Copy the workshop repo (JAPFA_REPO, default ../JAPFA/japfa-teaching) without build/output dirs.
//   2. Apply course-platform patches (SQLite adapter, Vite proxy, env files).
//   3. Overlay template/overrides/** — the starter (unsolved) version of each lesson file.
//   4. Collect the repo's working-copy version of each lesson file as its solution.
//   5. Encrypt the solutions with SOLUTION_PASSWORD (.env): the browser bundle only carries
//      ciphertext, so the answers cannot be read from DevTools without the trainer's password.
// Output: src/generated/workspace.json  { files: {path: content}, solutionsLocked: {salt, iv, data} }
//         template/build/**             (same files on disk, handy for running locally)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { join, relative, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lessons } from '../src/course/lessons.data.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(process.env.JAPFA_REPO ?? join(root, '..', 'JAPFA', 'japfa-teaching'))
const overridesDir = join(root, 'template', 'overrides')

// .env (KEY=value lines) — kept out of the bundle: Vite only exposes VITE_* variables.
function readEnv(file) {
  if (!existsSync(file)) return {}
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^(['"])(.*)\1$/, '$2')]),
  )
}
const solutionPassword = process.env.SOLUTION_PASSWORD ?? readEnv(join(root, '.env')).SOLUTION_PASSWORD
if (!solutionPassword) throw new Error('SOLUTION_PASSWORD is missing: set it in .env (see .env.example)')

// Must match src/runtime/solutions.ts.
const PBKDF2_ITERATIONS = 250_000
async function encrypt(text, password) {
  const { subtle } = globalThis.crypto
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const material = await subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  )
  const data = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
  const b64 = (bytes) => Buffer.from(bytes).toString('base64')
  return { salt: b64(salt), iv: b64(iv), iterations: PBKDF2_ITERATIONS, data: b64(new Uint8Array(data)) }
}

const INCLUDE = [
  'package.json',
  'package-lock.json',
  'backend/package.json',
  'backend/tsconfig.json',
  'backend/vitest.config.ts',
  'backend/src',
  'backend/tests',
  'backend/database',
  'frontend/package.json',
  'frontend/index.html',
  'frontend/postcss.config.js',
  'frontend/tailwind.config.js',
  'frontend/tsconfig.json',
  'frontend/tsconfig.app.json',
  'frontend/tsconfig.node.json',
  'frontend/vite.config.ts',
  'frontend/src',
  'frontend/tests',
]
const SKIP_DIRS = new Set(['node_modules', 'dist', '.taste-skill'])
// backend/data holds the local SQLite file; frontend/src/data is source code and must be kept.
const SKIP_PATHS = new Set(['backend/data'])

const toPosix = (p) => p.split('\\').join('/')
function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      const full = join(dir, entry.name)
      if (!SKIP_DIRS.has(entry.name) && !SKIP_PATHS.has(toPosix(relative(repo, full)))) walk(full, out)
    } else out.push(join(dir, entry.name))
  }
  return out
}

const files = {}
for (const item of INCLUDE) {
  const abs = join(repo, item)
  if (!existsSync(abs)) throw new Error(`Missing in repo: ${item} (${repo})`)
  const list = statSync(abs).isDirectory() ? walk(abs) : [abs]
  for (const f of list) files[toPosix(relative(repo, f))] = readFileSync(f, 'utf8')
}

// --- Course-platform patches -------------------------------------------------------------
// sql.js replaces node:sqlite (see backend/src/config/database.ts override).
const backendPkg = JSON.parse(files['backend/package.json'])
backendPkg.dependencies['sql.js'] = '^1.13.0'
files['backend/package.json'] = JSON.stringify(backendPkg, null, 2) + '\n'

// The API is reached through the Vite dev server (/api proxy), so the browser preview and the
// API share one origin inside the container.
files['frontend/.env'] = 'VITE_DATA_SOURCE=api\nVITE_API_BASE_URL=/api\n'
files['backend/.env'] = [
  'PORT=3000',
  'FRONTEND_ORIGIN=http://localhost:5173',
  // Fixed secret: the API restarts on every save, and tokens must stay valid across restarts.
  'JWT_SECRET=stockflow-course-platform-dev-secret-0f3a9c2e7b',
  'DATABASE_PATH=./data/stockflow.sqlite',
  '',
].join('\n')
const viteConfig = files['frontend/vite.config.ts']
const patchedVite = viteConfig.replace(
  'plugins: [vue()],',
  "plugins: [vue()],\n  server: { proxy: { '/api': 'http://localhost:3000' } },",
)
if (patchedVite === viteConfig) throw new Error('Could not patch frontend/vite.config.ts')
files['frontend/vite.config.ts'] = patchedVite

// --- Starter overrides + solutions -------------------------------------------------------
const solutions = {}
const lessonFiles = new Set(lessons.flatMap((l) => l.files))
for (const f of walk(overridesDir)) {
  const path = toPosix(relative(overridesDir, f))
  if (lessonFiles.has(path)) solutions[path] = files[path]
  files[path] = readFileSync(f, 'utf8')
}
for (const path of lessonFiles) {
  if (!solutions[path]) throw new Error(`Lesson file has no starter override: ${path}`)
}

mkdirSync(join(root, 'src', 'generated'), { recursive: true })
writeFileSync(
  join(root, 'src', 'generated', 'workspace.json'),
  JSON.stringify({
    builtAt: new Date().toISOString(),
    files,
    solutionsLocked: await encrypt(JSON.stringify(solutions), solutionPassword),
    // Requests for the in-platform API Tester (same collection participants know from Postman).
    collection: JSON.parse(
      readFileSync(join(repo, 'backend/postman/StockFlow-Items.postman_collection.json'), 'utf8'),
    ),
  }),
)
// Files are overwritten in place (node_modules / data are kept for local runs).
const buildDir = join(root, 'template', 'build')
for (const [path, content] of Object.entries(files)) {
  mkdirSync(dirname(join(buildDir, path)), { recursive: true })
  writeFileSync(join(buildDir, path), content)
}
console.log(
  `workspace: ${Object.keys(files).length} files, ${Object.keys(solutions).length} solutions (encrypted) (repo: ${repo})`,
)

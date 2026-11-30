// .vue IntelliSense: completion (script + template), hover, diagnostics, go to definition,
// auto-import, auto-closing tags — provided by the Vue language service in ./vue.worker.ts.
import * as volar from '@volar/monaco'
import type { WorkerLanguageService } from '@volar/monaco/worker'
import { conf as htmlConf, language as htmlLanguage } from 'monaco-editor/esm/vs/basic-languages/html/html'
import { monaco } from './monaco'
import type { VueWorkerCreateData } from './vue.worker'

// Syntax highlighting: HTML grammar with <script> embedded as TypeScript (the SFCs use lang="ts").
// 'vue-view' is the same grammar without language features (solution diff view).
function embedTypeScript(value: unknown): unknown {
  if (value === 'text/javascript') return 'typescript'
  if (Array.isArray(value)) return value.map(embedTypeScript)
  if (value && typeof value === 'object' && !(value instanceof RegExp))
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, embedTypeScript(v)]))
  return value
}
const vueLanguage = embedTypeScript(htmlLanguage) as typeof htmlLanguage
// Typing behaviour from the VS Code Vue extension's language configuration: brackets and quotes
// close automatically, also right before a tag, so `{{` becomes `{{}}` inside <p>…</p>.
const vueConf: monaco.languages.LanguageConfiguration = {
  ...htmlConf,
  brackets: [
    ['<!--', '-->'],
    ['<', '>'],
    ['{', '}'],
    ['(', ')'],
    ['[', ']'],
  ],
  autoClosingPairs: [
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: "'", close: "'", notIn: ['string', 'comment'] },
    { open: '"', close: '"', notIn: ['string', 'comment'] },
    { open: '`', close: '`', notIn: ['string', 'comment'] },
    { open: '<!--', close: '-->', notIn: ['comment', 'string'] },
  ],
  autoCloseBefore: ";:.,=}])><`'\" \n\t",
  surroundingPairs: [
    { open: "'", close: "'" },
    { open: '"', close: '"' },
    { open: '`', close: '`' },
    { open: '{', close: '}' },
    { open: '[', close: ']' },
    { open: '(', close: ')' },
    { open: '<', close: '>' },
  ],
}
for (const id of ['vue', 'vue-view']) {
  monaco.languages.register({ id, extensions: id === 'vue' ? ['.vue'] : [] })
  monaco.languages.setMonarchTokensProvider(id, vueLanguage)
  monaco.languages.setLanguageConfiguration(id, vueConf)
}

// Mirrors frontend/tsconfig.app.json (paths are absolute in the worker's file system).
const compilerOptions = {
  target: 'ES2022',
  module: 'ESNext',
  moduleResolution: 'Bundler',
  strict: true,
  noUncheckedIndexedAccess: true,
  jsx: 'preserve',
  resolveJsonModule: true,
  isolatedModules: true,
  esModuleInterop: true,
  skipLibCheck: true,
  lib: ['ES2022', 'DOM', 'DOM.Iterable'],
  // course-shims: packages whose typings are not loaded in the browser (icon set), see below.
  types: ['vite/client', 'course-shims'],
  baseUrl: '/frontend',
  paths: { '@/*': ['src/*'] },
}

// Auto-import edits: when the file already imports from the same module, add the name to that
// import (as VS Code does) instead of writing a second `import … from 'vue'` line.
function mergeIntoExistingImport(
  model: monaco.editor.ITextModel,
  edits: monaco.editor.ISingleEditOperation[] | undefined,
): monaco.editor.ISingleEditOperation[] | undefined {
  if (!edits || edits.length !== 1) return edits
  const added = (edits[0]!.text ?? '').match(/^import \{ ([\w$]+) \} from (['"])([^'"]+)\2;?\n$/)
  if (!added) return edits
  const [, name, , source] = added
  const lines = model.getLinesContent()
  const index = lines.findIndex((line) => {
    const m = line.match(/^import \{([^}]*)\} from (['"])([^'"]+)\2/)
    return m && m[3] === source && !line.startsWith('import type')
  })
  if (index === -1) return edits
  const line = lines[index]!
  const names = line.slice(line.indexOf('{') + 1, line.indexOf('}')).split(',').map((n) => n.trim())
  if (names.includes(name!)) return []
  const column = line.indexOf('{') + 2 // after "{"
  const insertAt = line[column - 1] === ' ' ? column + 1 : column
  return [{ range: new monaco.Range(index + 1, insertAt, index + 1, insertAt), text: `${name}, ` }]
}

// Volar registers its providers through this object; completion items pass through the
// import-merging step above.
const languagesAdapter = Object.create(monaco.languages)
languagesAdapter.registerCompletionItemProvider = (
  id: string,
  provider: monaco.languages.CompletionItemProvider,
) => {
  const resolve = provider.resolveCompletionItem?.bind(provider)
  if (resolve)
    provider.resolveCompletionItem = async (item, token) => {
      const resolved = await resolve(item, token)
      const model = monaco.editor.getModels().find((m) => m.getLanguageId() === 'vue' && m.isAttachedToEditor())
      if (resolved && model) resolved.additionalTextEdits = mergeIntoExistingImport(model, resolved.additionalTextEdits)
      return resolved
    }
  return monaco.languages.registerCompletionItemProvider(id, provider)
}

let dispose: (() => void) | undefined
let starting: Promise<void> | undefined

/**
 * (Re)starts the Vue language service with the project files and node_modules type definitions.
 * Called once the type definitions are available (cached from a previous visit, or after
 * npm install), and again only if they changed.
 */
export function activateVue(libs: Record<string, string>, projectFiles: Record<string, string>) {
  const run = async () => {
    dispose?.()
    const files: Record<string, string> = {}
    for (const [path, content] of Object.entries(projectFiles)) files['/' + path] = content
    for (const [path, content] of Object.entries(libs)) files['/' + path] = content
    files['/node_modules/@types/course-shims/index.d.ts'] = `declare module '@heroicons/vue/*';`

    const worker = monaco.editor.createWebWorker<WorkerLanguageService>({
      moduleId: 'vs/language/vue/vueWorker',
      label: 'vue',
      createData: { files, compilerOptions } satisfies VueWorkerCreateData,
    })
    if (import.meta.env.DEV) (window as any).__vueWorker = worker
    const languages = ['vue']
    // Every project .vue/.ts model, so cross-file types (components, composables) are live.
    const getSyncUris = () =>
      monaco.editor
        .getModels()
        .filter((m) => m.uri.scheme === 'file' && !m.uri.path.startsWith('/node_modules/'))
        .filter((m) => /\.(vue|ts)$/.test(m.uri.path))
        .map((m) => m.uri)

    const markers = volar.activateMarkers(worker, languages, 'vue', getSyncUris, monaco.editor as any)
    const autoInsertion = volar.activateAutoInsertion(worker, languages, getSyncUris, monaco.editor as any)
    const providers = await volar.registerProviders(worker, languages, getSyncUris, languagesAdapter)
    dispose = () => {
      markers.dispose()
      autoInsertion.dispose()
      providers.dispose()
      worker.dispose()
    }
  }
  starting = (starting ?? Promise.resolve()).then(run, run)
  return starting
}

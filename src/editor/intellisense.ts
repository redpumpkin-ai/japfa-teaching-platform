// VS Code-style IntelliSense for the course editor:
//  - every project .ts file is a Monaco model, so cross-file symbols are known;
//  - type definitions from the participant's node_modules (express, @types/node, vue, axios…)
//    are loaded into the TypeScript worker after npm install (and cached for the next visit);
//  - auto-import completions and "Add import" quick fixes, like VS Code.
import { monaco, modelFor } from './monaco'
import { get, set, createStore } from 'idb-keyval'

const ts = monaco.languages.typescript
const typesCache = createStore('japfa-course-types', 'libs')

// Everything that changes the TypeScript "defaults" restarts Monaco's TS worker, and a fresh
// worker only knows the files it is told about. So: configure once, up front, and re-sync every
// project file whenever the worker could have been recreated.
ts.typescriptDefaults.setCompilerOptions({
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.NodeJs,
  allowNonTsExtensions: true,
  allowSyntheticDefaultImports: true,
  esModuleInterop: true,
  resolveJsonModule: true,
  strict: true,
  skipLibCheck: true,
  lib: ['esnext', 'dom', 'dom.iterable'],
  // Frontend alias, same as frontend/tsconfig.app.json.
  baseUrl: 'file:///frontend',
  paths: { '@/*': ['src/*'] },
})
ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false })
// Go to Definition comes from the provider below (full-span links, like VS Code).
ts.typescriptDefaults.setModeConfiguration({
  completionItems: true,
  hovers: true,
  documentSymbols: true,
  definitions: false,
  references: true,
  documentHighlights: true,
  rename: true,
  diagnostics: true,
  documentRangeFormattingEdits: true,
  signatureHelp: true,
  onTypeFormattingEdits: true,
  codeActions: true,
  inlayHints: true,
})
ts.typescriptDefaults.setEagerModelSync(true)
// Until the real type definitions arrive (first visit: after npm install), any package import is
// accepted, so participants don't see a wall of "Cannot find module" errors while it loads.
// Relative imports are never matched by this pattern, so project typos still show up.
ts.typescriptDefaults.setExtraLibs([
  { filePath: 'file:///node_modules/@types/course-loading/index.d.ts', content: "declare module '*';" },
])

const isTs = (p: string) => /\.(m|c)?ts$/.test(p)
let projectUris: monaco.Uri[] = []
let projectFiles: Record<string, string> = {}

// The TypeScript mode registers lazily, once the first TypeScript model exists.
async function typeScriptWorker() {
  for (let i = 0; i < 100; i++) {
    try {
      return await ts.getTypeScriptWorker()
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('TypeScript language service did not start')
}

async function syncProject() {
  const getWorker = await typeScriptWorker()
  await getWorker(...projectUris)
}

/** Creates a model for every TypeScript file of the workspace and syncs them to the worker. */
export async function loadProjectModels(files: Record<string, string>) {
  projectFiles = files
  // .vue files get models too: the Vue language service reads them (and keeps them in sync).
  for (const p of Object.keys(files)) if (p.endsWith('.vue')) modelFor(p, files[p]!)
  projectUris = Object.keys(files)
    .filter(isTs)
    .map((p) => modelFor(p, files[p]!).uri)
  await syncProject()
}

// Packages whose full typings are not worth loading in the browser (icon sets with thousands
// of files, Vite plugin internals). Shorthand ambient modules keep their imports error-free.
const SHIMS = `declare module '@heroicons/vue/*';
declare module '@vitejs/plugin-vue';
`
let appliedSignature = ''
const signatureOf = (libs: Record<string, string>) =>
  Object.entries(libs)
    .map(([p, c]) => p + ':' + c.length)
    .sort()
    .join('|')

async function applyLibs(libs: Record<string, string>) {
  const signature = signatureOf(libs)
  if (signature === appliedSignature) return // identical to what the worker already has
  appliedSignature = signature
  ts.typescriptDefaults.setExtraLibs([
    ...Object.entries(libs).map(([path, content]) => ({ filePath: 'file:///' + path, content })),
    { filePath: 'file:///node_modules/@types/course-shims/index.d.ts', content: SHIMS },
  ])
  await syncProject()
  const { activateVue } = await import('./vue-intellisense')
  await activateVue(libs, projectFiles)
}

/** Cached libraries from a previous visit: IntelliSense works before npm install finishes. */
export async function loadCachedTypes() {
  try {
    const libs = await get<Record<string, string>>('libs', typesCache)
    if (libs) await applyLibs(libs)
  } catch {
    /* no cache */
  }
}

export async function setTypeLibraries(libs: Record<string, string>) {
  await applyLibs(libs)
  try {
    await set('libs', libs, typesCache)
  } catch {
    /* storage unavailable */
  }
}

// ---------------------------------------------------------------------------------------------
// Auto-import completions (Monaco's built-in provider never offers symbols that are not yet
// imported). Items show the module they come from and insert the import on accept.
type AutoImportEntry = {
  name: string
  kind: string
  sortText: string
  source: string
  moduleSpecifier: string
  data: unknown
}
type Span = { start: number; length: number }
type CourseWorker = {
  getDefinitionAndBoundSpan(
    f: string,
    p: number,
  ): Promise<{ textSpan: Span; definitions: { fileName: string; textSpan: Span }[] } | null>
  getAutoImportCompletions(f: string, p: number): Promise<{ isIncomplete: boolean; entries: AutoImportEntry[] } | null>
  getAutoImportEdits(
    f: string,
    p: number,
    name: string,
    source: string,
    data: unknown,
  ): Promise<{
    detail: string
    documentation: string
    actions: string[]
    changes: { span: { start: number; length: number }; newText: string }[]
  } | null>
}

const K = monaco.languages.CompletionItemKind
const kindOf = (k: string) =>
  ({
    function: K.Function,
    method: K.Method,
    class: K.Class,
    interface: K.Interface,
    type: K.Interface,
    enum: K.Enum,
    const: K.Constant,
    let: K.Variable,
    var: K.Variable,
    alias: K.Reference,
    module: K.Module,
    property: K.Property,
  })[k] ?? K.Variable

type ImportItem = monaco.languages.CompletionItem & {
  _resolve?: { uri: monaco.Uri; offset: number; entry: AutoImportEntry }
}

async function workerFor(uri: monaco.Uri) {
  const getWorker = await typeScriptWorker()
  return (await getWorker(uri)) as unknown as CourseWorker
}

monaco.languages.registerCompletionItemProvider('typescript', {
  async provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position)
    if (!word.word) return { suggestions: [] }
    const offset = model.getOffsetAt(position)
    const worker = await workerFor(model.uri)
    const result = await worker.getAutoImportCompletions(model.uri.toString(), offset)
    if (!result || model.isDisposed()) return { suggestions: [] }
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn)
    const suggestions: ImportItem[] = result.entries.map((entry) => ({
      label: { label: entry.name, description: entry.moduleSpecifier },
      kind: kindOf(entry.kind),
      insertText: entry.name,
      filterText: entry.name,
      sortText: entry.sortText,
      range,
      detail: `Auto import from '${entry.moduleSpecifier}'`,
      _resolve: { uri: model.uri, offset, entry },
    }))
    return { suggestions, incomplete: result.isIncomplete }
  },

  async resolveCompletionItem(item: ImportItem) {
    const r = item._resolve
    const model = r && monaco.editor.getModel(r.uri)
    if (!r || !model) return item
    const worker = await workerFor(r.uri)
    const edits = await worker.getAutoImportEdits(
      r.uri.toString(),
      r.offset,
      r.entry.name,
      r.entry.source,
      r.entry.data,
    )
    if (!edits) return item
    item.detail = edits.actions[0] ?? item.detail
    item.documentation = {
      value: '```typescript\n' + edits.detail + '\n```' + (edits.documentation ? '\n\n' + edits.documentation : ''),
    }
    item.additionalTextEdits = edits.changes.map((c) => {
      const start = model.getPositionAt(c.span.start)
      const end = model.getPositionAt(c.span.start + c.span.length)
      return {
        range: new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
        text: c.newText,
      }
    })
    return item
  },
})

// ---------------------------------------------------------------------------------------------
// Go to Definition / Ctrl+hover links. Same as Monaco's built-in provider, plus the "bound span":
// hovering an import path underlines the whole path, as in VS Code.
function spanRange(model: monaco.editor.ITextModel, span: Span) {
  const start = model.getPositionAt(span.start)
  const end = model.getPositionAt(span.start + span.length)
  return new monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column)
}

function modelForFile(fileName: string) {
  const uri = monaco.Uri.parse(fileName)
  const existing = monaco.editor.getModel(uri)
  if (existing) return existing
  const lib = ts.typescriptDefaults.getExtraLibs()[fileName]
  return lib ? monaco.editor.createModel(lib.content, 'typescript', uri) : null
}

monaco.languages.registerDefinitionProvider('typescript', {
  async provideDefinition(model, position) {
    const worker = await workerFor(model.uri)
    const result = await worker.getDefinitionAndBoundSpan(model.uri.toString(), model.getOffsetAt(position))
    if (!result || model.isDisposed()) return null
    let origin = spanRange(model, result.textSpan)
    // String literal (import path): underline the text between the quotes.
    if (/^(['"`]).*$/s.test(model.getValueInRange(origin)) && origin.startLineNumber === origin.endLineNumber)
      origin = new monaco.Range(origin.startLineNumber, origin.startColumn + 1, origin.endLineNumber, origin.endColumn - 1)
    const links: monaco.languages.LocationLink[] = []
    for (const d of result.definitions) {
      const target = modelForFile(d.fileName)
      if (target) links.push({ uri: target.uri, range: spanRange(target, d.textSpan), originSelectionRange: origin })
    }
    return links
  },
})

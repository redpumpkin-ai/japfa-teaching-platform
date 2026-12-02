// Workspace-wide search & replace (VS Code's Search view). Searches the participant's current
// file contents in the store; replacements go through Monaco models so Ctrl+Z can undo them.
import { computed, reactive, ref, watch } from 'vue'
import { store } from './store'
import { workspacePaths } from './runtime/workspace'
import { updateFile } from './runtime/container'
import { monaco, modelFor } from './editor/monaco'

export const search = reactive({
  query: '',
  replace: '',
  showReplace: false,
  matchCase: false,
  wholeWord: false,
  regex: false,
  showDetails: false,
  include: '',
  exclude: '',
  /** Bumped to ask the search input to take focus (keyboard shortcut). */
  focusTick: 0,
})

export type SearchMatch = {
  start: number
  end: number
  line: number
  col: number
  text: string
  /** Line text around the match, for the result preview. */
  before: string
  after: string
}
export type FileResult = { path: string; matches: SearchMatch[] }

const MAX_MATCHES = 5000

// Debounced copy of the query options so typing stays smooth.
const active = ref({ ...search })
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => [search.query, search.matchCase, search.wholeWord, search.regex, search.include, search.exclude],
  () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      active.value = { ...search }
      dismissed.clear()
    }, 160)
  },
)

/** Files the participant removed from the results (VS Code's "Dismiss"). */
export const dismissed = reactive(new Set<string>())

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function buildRegex(o: typeof search): RegExp | string | null {
  if (!o.query) return null
  let source = o.regex ? o.query : escapeRe(o.query)
  if (o.wholeWord) source = `\\b(?:${source})\\b`
  try {
    return new RegExp(source, 'gm' + (o.matchCase ? '' : 'i'))
  } catch (e) {
    return (e as Error).message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, '')
  }
}

// "src, *.vue" style patterns: a bare name matches any path segment, globs use * / ** / ?.
function globList(text: string): RegExp[] {
  return text
    .split(',')
    .map((p) => p.trim().replace(/^\.\//, ''))
    .filter(Boolean)
    .map((p) => {
      if (!/[*?]/.test(p)) return new RegExp(`(^|/)${escapeRe(p.replace(/\/$/, ''))}(/|$)`, 'i')
      const re = p
        .split(/(\*\*\/?|\*|\?)/)
        .map((part) =>
          part === '**/' || part === '**' ? '(?:.*/)?' + (part === '**' ? '.*' : '') : part === '*' ? '[^/]*' : part === '?' ? '[^/]' : escapeRe(part),
        )
        .join('')
      return new RegExp(`(^|/)${re}$`, 'i')
    })
}

export const searchError = computed(() => {
  const re = buildRegex(active.value)
  return typeof re === 'string' ? re : ''
})

export const results = computed<FileResult[]>(() => {
  const o = active.value
  const re = buildRegex(o)
  if (!re || typeof re === 'string') return []
  const include = globList(o.include)
  const exclude = globList(o.exclude)
  const out: FileResult[] = []
  let total = 0
  for (const path of workspacePaths) {
    if (include.length && !include.some((g) => g.test(path))) continue
    if (exclude.some((g) => g.test(path))) continue
    const text = store.files[path]
    if (!text) continue
    const matches = findIn(text, re, MAX_MATCHES - total)
    if (!matches.length) continue
    out.push({ path, matches })
    total += matches.length
    if (total >= MAX_MATCHES) break
  }
  return out
})

export const visibleResults = computed(() => results.value.filter((r) => !dismissed.has(r.path)))
export const totals = computed(() => ({
  files: visibleResults.value.length,
  matches: visibleResults.value.reduce((n, r) => n + r.matches.length, 0),
  capped: results.value.reduce((n, r) => n + r.matches.length, 0) >= MAX_MATCHES,
}))

function findIn(text: string, re: RegExp, limit: number): SearchMatch[] {
  const out: SearchMatch[] = []
  const lineStarts = [0]
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lineStarts.push(i + 1)
  re.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) && out.length < limit) {
    if (m[0] === '') {
      re.lastIndex++ // zero-length match (e.g. "^"): VS Code skips these too
      continue
    }
    const start = m.index
    const end = start + m[0].length
    let lo = 0
    let hi = lineStarts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (lineStarts[mid]! <= start) lo = mid
      else hi = mid - 1
    }
    const lineStart = lineStarts[lo]!
    const nl = text.indexOf('\n', start)
    const lineEnd = nl === -1 ? text.length : nl
    out.push({
      start,
      end,
      line: lo + 1,
      col: start - lineStart + 1,
      // A multi-line regex match shows only its first line in the preview.
      text: text.slice(start, Math.min(end, lineEnd)),
      before: text.slice(lineStart, start),
      after: end <= lineEnd ? text.slice(end, lineEnd) : '',
    })
  }
  return out
}

/** Text a match turns into: regex mode understands $1, $&, … like VS Code. */
export function replacementFor(m: { text: string }, full?: string): string {
  if (!search.regex) return search.replace
  const re = buildRegex(search)
  if (!re || typeof re === 'string') return search.replace
  const single = new RegExp(re.source, re.flags.replace('g', ''))
  return (full ?? m.text).replace(single, search.replace)
}

// ---------------------------------------------------------------------------------------------
// Replace

function applyReplacements(path: string, matches: SearchMatch[]) {
  const current = store.files[path] ?? ''
  const model = modelFor(path, current)
  const edits = matches.map((m) => {
    const from = model.getPositionAt(m.start)
    const to = model.getPositionAt(m.end)
    return {
      range: new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column),
      text: replacementFor(m, current.slice(m.start, m.end)),
    }
  })
  if (!edits.length) return
  // One undo step per file, like VS Code.
  model.pushStackElement()
  model.pushEditOperations([], edits, () => null)
  model.pushStackElement()
  updateFile(path, model.getValue())
}

export function replaceOne(path: string, match: SearchMatch) {
  applyReplacements(path, [match])
}

export function replaceInFile(path: string) {
  const file = results.value.find((r) => r.path === path)
  if (file) applyReplacements(path, file.matches)
}

export function replaceAll() {
  const { files, matches } = totals.value
  if (!matches) return
  const label = search.replace ? `'${search.replace}'` : 'teks kosong'
  if (!confirm(`Ganti ${matches} hasil di ${files} file dengan ${label}?`)) return
  for (const r of visibleResults.value) applyReplacements(r.path, r.matches)
}

// ---------------------------------------------------------------------------------------------
// Opening results & keyboard shortcuts

/** Opens a result in the editor with the match selected. */
export function revealMatch(path: string, m: SearchMatch) {
  store.openPath = path
  store.reveal = { path, start: m.start, end: m.end, nonce: Date.now() }
}

/** The editor registers this so Ctrl+Shift+F can start from the selected text. */
let selectionReader: () => string = () => ''
export const setSelectionReader = (fn: () => string) => (selectionReader = fn)

export function openSearch(withReplace = false) {
  store.showTree = true
  store.sideView = 'search'
  if (withReplace) search.showReplace = true
  const selected = selectionReader()
  if (selected && !selected.includes('\n')) search.query = selected
  search.focusTick++
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey || e.altKey) return
    const key = e.key.toLowerCase()
    if (key !== 'f' && key !== 'h') return
    e.preventDefault()
    e.stopPropagation()
    openSearch(key === 'h')
  },
  true,
)

// "Changes" view (VS Code's Source Control, minus git): which files differ from the starter,
// how much, and the Ctrl+S habit. Everything is saved automatically; Ctrl+S just saves now.
import { computed, reactive } from 'vue'
import { store } from './store'
import { starterOf, workspace, workspacePaths } from './runtime/workspace'
import { saveNow, updateFile } from './runtime/container'
import { modelFor } from './editor/monaco'

export type ChangedFile = { path: string; added: number; removed: number }

const splitLines = (s: string) => (s === '' ? [] : s.split('\n'))

/** Added / removed line counts between two texts (LCS on the lines that differ). */
export function lineStats(before: string, after: string) {
  const a = splitLines(before)
  const b = splitLines(after)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) endA--, endB--
  const n = endA - start
  const m = endB - start
  if (!n || !m || n * m > 4_000_000) return { added: m, removed: n }
  // One-row LCS table over the changed middle part.
  let prev = new Uint32Array(m + 1)
  let cur = new Uint32Array(m + 1)
  for (let i = 1; i <= n; i++) {
    const line = a[start + i - 1]
    for (let j = 1; j <= m; j++)
      cur[j] = line === b[start + j - 1] ? prev[j - 1]! + 1 : Math.max(prev[j]!, cur[j - 1]!)
    ;[prev, cur] = [cur, prev]
  }
  const common = prev[m]!
  return { added: m - common, removed: n - common }
}

const statsCache = new Map<string, { content: string } & ChangedFile>()

export const changedFiles = computed<ChangedFile[]>(() =>
  workspacePaths
    .filter((p) => store.files[p] !== undefined && store.files[p] !== workspace.files[p])
    .map((path) => {
      const content = store.files[path]!
      const hit = statsCache.get(path)
      if (hit?.content === content) return hit
      const entry = { path, content, ...lineStats(starterOf(path), content) }
      statsCache.set(path, entry)
      return entry
    }),
)

/** Opens a file as a diff (starter ↔ current) in the editor area. */
export function openChanges(path: string) {
  store.openPath = path
  store.diffPath = path
}

/** Back to the starter version; Ctrl+Z in the editor can undo it. */
export async function revertFile(path: string) {
  // Nothing left to compare: leave the diff first (as VS Code closes it), then revert.
  if (store.diffPath === path) {
    store.diffPath = ''
    await new Promise((r) => setTimeout(r))
  }
  const starter = starterOf(path)
  modelFor(path, store.files[path] ?? '') // make sure a model exists, so the revert is undoable
  modelFor(path, starter)
  updateFile(path, starter)
}

export async function revertAll() {
  const files = changedFiles.value
  if (!files.length) return
  if (!confirm(`Kembalikan ${files.length} file ke versi starter? Ctrl+Z di tiap file bisa membatalkan.`)) return
  for (const f of files) await revertFile(f.path)
}

// ---------------------------------------------------------------------------------------------
// Ctrl+S: participants press it out of habit. Instead of the browser's "Save page as…",
// save immediately and say that saving is automatic here.
export const toast = reactive({ text: '', visible: false })
let toastTimer: ReturnType<typeof setTimeout> | undefined

export function showToast(text: string) {
  toast.text = text
  toast.visible = true
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.visible = false), 2200)
}

window.addEventListener(
  'keydown',
  (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 's') return
    e.preventDefault()
    e.stopPropagation()
    saveNow().then(
      () => showToast('Tersimpan. Di platform ini semua perubahan juga tersimpan otomatis.'),
      () => showToast('Perubahan tersimpan di browser; runtime belum siap.'),
    )
  },
  true,
)

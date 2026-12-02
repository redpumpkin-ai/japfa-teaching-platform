<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import Icon from './Icon.vue'
import { monaco, modelFor, languageOf } from '../editor/monaco'
import { store } from '../store'
import { updateFile, isModified } from '../runtime/container'
import { currentLesson } from '../course/actions'
import { revertFile } from '../changes'
import { starterOf } from '../runtime/workspace'
import { results, setSelectionReader } from '../search'

const host = ref<HTMLDivElement>()
const editor = shallowRef<monaco.editor.IStandaloneCodeEditor>()
let decorations: monaco.editor.IEditorDecorationsCollection | undefined
// Open editor tabs: a file path, or "diff:<path>" for its comparison with the starter
// (a separate tab, as VS Code opens "Working Tree" diffs).
const recent = ref<string[]>([])
const DIFF = 'diff:'
const pathOf = (key: string) => (key.startsWith(DIFF) ? key.slice(DIFF.length) : key)
function addTab(key: string) {
  if (!recent.value.includes(key)) recent.value = [...recent.value, key].slice(-6)
}

function show(path: string) {
  if (!editor.value || !path) return
  const model = modelFor(path, store.files[path] ?? '')
  if (editor.value.getModel() !== model) editor.value.setModel(model)
  addTab(store.diffPath === path ? DIFF + path : path)
  highlightTodos()
}

// Highlight the lines that carry the current lesson's TODO marker, and jump to the first one.
function highlightTodos() {
  const model = editor.value?.getModel()
  const lesson = currentLesson()
  if (!model || !lesson) return
  const ranges = model.findMatches(lesson.id, false, false, true, null, false)
  decorations?.clear()
  decorations = editor.value!.createDecorationsCollection(
    ranges.map((m) => ({
      range: m.range,
      options: {
        isWholeLine: true,
        className: 'todo-line',
        linesDecorationsClassName: 'todo-gutter',
        overviewRuler: { color: '#e0a030', position: monaco.editor.OverviewRulerLane.Center },
      },
    })),
  )
  const first = ranges[0]
  if (first) editor.value!.revealLineNearTop(first.range.startLineNumber)
}

onMounted(() => {
  editor.value = monaco.editor.create(host.value!, {
    automaticLayout: true,
    fontSize: 13.5,
    fontFamily: "'Cascadia Code', 'JetBrains Mono', Consolas, monospace",
    fontLigatures: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    tabSize: 2,
    renderLineHighlight: 'all',
    padding: { top: 10 },
    smoothScrolling: true,
    wordWrap: 'on',
    // Suggestions come from the language services (TypeScript / Vue), as in VS Code.
    wordBasedSuggestions: 'off',
    wrappingIndent: 'indent',
  })
  editor.value.onDidChangeModelContent(() => {
    const model = editor.value!.getModel()
    if (!model) return
    const path = model.uri.path.slice(1)
    const value = model.getValue()
    if (store.files[path] !== value) updateFile(path, value)
  })
  show(store.openPath)
  setSelectionReader(() => {
    const ed = editor.value
    const sel = ed?.getSelection()
    if (!ed || !sel) return ''
    if (!sel.isEmpty()) return ed.getModel()?.getValueInRange(sel) ?? ''
    return ed.getModel()?.getWordAtPosition(sel.getStartPosition())?.word ?? ''
  })
})
onBeforeUnmount(() => {
  closeDiff()
  diffEditor?.dispose()
  editor.value?.dispose()
  opener.dispose()
})

// Go to Definition / Ctrl+click into another project file opens it here, like VS Code.
// Library files (node_modules) keep Monaco's inline peek view.
const opener = monaco.editor.registerEditorOpener({
  openCodeEditor(_source, resource, selection) {
    const path = resource.path.replace(/^\//, '')
    if (!(path in store.files)) return false
    store.openPath = path
    setTimeout(() => {
      const ed = editor.value
      if (!ed || !selection) return
      if ('startLineNumber' in selection) {
        ed.setSelection(selection)
        ed.revealRangeInCenter(selection)
      } else {
        ed.setPosition(selection)
        ed.revealPositionInCenter(selection)
      }
      ed.focus()
    })
    return true
  },
})

watch(() => store.openPath, show)

// ---------------------------------------------------------------------------------------------
// Changes view: the open file as a diff, starter (left, read-only) ↔ your code (right, editable).
const diffHost = ref<HTMLDivElement>()
const isDiff = computed(() => !!store.diffPath && store.diffPath === store.openPath)
let diffEditor: monaco.editor.IStandaloneDiffEditor | undefined
let starterModel: monaco.editor.ITextModel | undefined

function openDiff(path: string) {
  if (!diffHost.value) return
  if (!diffEditor) {
    diffEditor = monaco.editor.createDiffEditor(diffHost.value, {
      automaticLayout: true,
      originalEditable: false,
      renderSideBySide: true,
      // Narrow editor column: Monaco switches to the inline (unified) view by itself.
      useInlineViewWhenSpaceIsLimited: true,
      renderOverviewRuler: false,
      renderGutterMenu: false,
      minimap: { enabled: false },
      fontSize: 13.5,
      fontFamily: "'Cascadia Code', 'JetBrains Mono', Consolas, monospace",
      scrollBeyondLastLine: false,
      wordWrap: 'on',
    })
    diffEditor.getModifiedEditor().updateOptions({ wordBasedSuggestions: 'off' })
    diffEditor.getModifiedEditor().onDidChangeModelContent(() => {
      const model = diffEditor!.getModifiedEditor().getModel()
      if (!model) return
      const p = model.uri.path.slice(1)
      if (store.files[p] !== model.getValue()) updateFile(p, model.getValue())
    })
  }
  starterModel?.dispose()
  // Plain highlighting for .vue on the starter side: it is not part of the project.
  const lang = languageOf(path) === 'vue' ? 'vue-view' : languageOf(path)
  starterModel = monaco.editor.createModel(starterOf(path), lang)
  diffEditor.setModel({ original: starterModel, modified: modelFor(path, store.files[path] ?? '') })
  const first = () => {
    const change = diffEditor?.getLineChanges()?.[0]
    if (change) diffEditor!.getModifiedEditor().revealLineInCenter(Math.max(change.modifiedStartLineNumber, 1))
  }
  setTimeout(first, 120)
}
function closeDiff() {
  diffEditor?.setModel(null)
  starterModel?.dispose()
  starterModel = undefined
}
// Opening another file (tree, tabs, search) leaves the diff, like VS Code's editor tabs.
watch(
  () => store.openPath,
  (p) => {
    if (store.diffPath && p !== store.diffPath) store.diffPath = ''
  },
)
watch(
  [isDiff, () => store.openPath],
  ([diff]) => nextTick(() => (diff ? openDiff(store.openPath) : closeDiff())),
)
watch(isDiff, (diff) => diff && addTab(DIFF + store.openPath))
const activeTab = computed(() => (isDiff.value ? DIFF + store.openPath : store.openPath))

function activate(key: string) {
  const path = pathOf(key)
  store.diffPath = key.startsWith(DIFF) ? path : ''
  store.openPath = path
}
/** Leave the comparison: its tab closes and the plain file stays open. */
function exitDiff() {
  const path = store.openPath
  recent.value = recent.value.filter((k) => k !== DIFF + path)
  store.diffPath = ''
  addTab(path)
}
const toggleDiff = () => (isDiff.value ? exitDiff() : (store.diffPath = store.openPath))

// Search view: select the clicked result, and mark every match of the open file (VS Code style).
watch(
  () => store.reveal,
  (r) => {
    const ed = editor.value
    if (!ed || !r) return
    show(r.path)
    const model = ed.getModel()!
    const from = model.getPositionAt(r.start)
    const to = model.getPositionAt(r.end)
    const range = new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column)
    ed.setSelection(range)
    ed.revealRangeInCenterIfOutsideViewport(range)
    ed.focus()
  },
  { flush: 'post' },
)
let searchMarks: monaco.editor.IEditorDecorationsCollection | undefined
watch(
  [() => results.value.find((r) => r.path === store.openPath), () => store.sideView, editor],
  ([file, view]) => {
    const ed = editor.value
    if (!ed) return
    searchMarks ??= ed.createDecorationsCollection()
    const model = ed.getModel()
    if (!file || view !== 'search' || !model) return searchMarks.clear()
    searchMarks.set(
      file.matches.map((m) => {
        const a = model.getPositionAt(m.start)
        const b = model.getPositionAt(m.end)
        return {
          range: new monaco.Range(a.lineNumber, a.column, b.lineNumber, b.column),
          options: {
            className: 'search-hit',
            overviewRuler: { color: '#d18616', position: monaco.editor.OverviewRulerLane.Center },
          },
        }
      }),
    )
  },
)
watch(() => store.lessonId, highlightTodos)
// External changes (apply solution / reset to starter) flow back into the model.
watch(
  () => store.files[store.openPath],
  (content) => {
    if (content !== undefined && editor.value?.getModel()?.getValue() !== content)
      modelFor(store.openPath, content)
  },
)

const fileName = (p: string) => p.split('/').pop()
function close(key: string) {
  // Closing the comparison you are looking at brings back the file itself.
  if (key === activeTab.value && key.startsWith(DIFF)) return exitDiff()
  recent.value = recent.value.filter((k) => k !== key)
  if (key === activeTab.value && recent.value.length) activate(recent.value.at(-1)!)
}
// Ctrl+W belongs to the browser (it closes the browser tab and a page cannot stop it), so the
// editor tab closes with Alt+W instead.
function onKey(e: KeyboardEvent) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.key.toLowerCase() !== 'w') return
  e.preventDefault()
  e.stopPropagation()
  close(activeTab.value)
}
window.addEventListener('keydown', onKey, true)
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))

function reset() {
  if (confirm(`Kembalikan ${fileName(store.openPath)} ke versi awal (starter)? Ctrl+Z bisa membatalkan.`))
    revertFile(store.openPath)
}
</script>

<template>
  <section class="pane editor-pane">
    <div class="pane-head file-tabs">
      <div class="tabs">
        <button
          v-for="k in recent"
          :key="k"
          class="tab ftab"
          :class="{ active: k === activeTab, 'diff-tab': k.startsWith(DIFF) }"
          :title="k.startsWith(DIFF) ? `${pathOf(k)} · starter ↔ kode Anda` : k"
          @click="activate(k)"
        >
          <Icon v-if="k.startsWith(DIFF)" name="diff" :size="13" class="diff-ico" />
          <span>{{ fileName(pathOf(k)) }}<template v-if="k.startsWith(DIFF)"> ↔ starter</template></span>
          <span
            v-if="!k.startsWith(DIFF) && isModified(k)"
            class="mod"
            title="Diubah dari versi starter · tersimpan otomatis"
          />
          <span
            class="x"
            role="button"
            :aria-label="k.startsWith(DIFF) ? 'Tutup perbandingan' : 'Tutup tab'"
            :title="k.startsWith(DIFF) ? 'Tutup perbandingan (Alt+W)' : 'Tutup tab (Alt+W)'"
            @click.stop="close(k)"
            ><Icon name="close" :size="12"
          /></span>
        </button>
      </div>
      <div style="flex: 1" />
      <button
        class="btn btn-ghost btn-sm head-btn"
        :class="{ on: isDiff }"
        :disabled="!isDiff && !isModified(store.openPath)"
        :title="isDiff ? 'Kembali ke editor biasa' : 'Bandingkan dengan versi starter'"
        :aria-label="isDiff ? 'Kembali ke editor biasa' : 'Bandingkan dengan versi starter'"
        @click="toggleDiff"
      >
        <Icon name="diff" :size="14" /> <span class="head-label">{{ isDiff ? 'Tutup perubahan' : 'Perubahan' }}</span>
      </button>
      <button
        class="btn btn-ghost btn-sm head-btn"
        :disabled="!isModified(store.openPath) || starterOf(store.openPath) === undefined"
        title="Kembalikan file ke versi starter"
        @click="reset"
      >
        <Icon name="undo" :size="14" /> <span class="head-label">Reset file</span>
      </button>
    </div>
    <div class="crumb mono">
      {{ store.openPath.split('/').join('  ›  ') }}
      <span v-if="isDiff" class="diff-note">· starter ↔ kode Anda (tersimpan otomatis)</span>
    </div>
    <div v-show="!isDiff" ref="host" class="host" />
    <div v-show="isDiff" ref="diffHost" class="host" />
  </section>
</template>

<style scoped>
.editor-pane {
  height: 100%;
  container: editorpane / inline-size;
}
.head-btn {
  flex: none;
}
.head-btn.on {
  background: var(--brand-soft);
  color: var(--brand-strong);
}
.diff-tab {
  font-style: italic;
}
.diff-ico {
  color: var(--info);
}
.diff-note {
  color: var(--info);
}
@container editorpane (max-width: 640px) {
  .head-label {
    display: none;
  }
}
.file-tabs {
  padding-left: 6px;
}

.ftab {
  font-size: 12.5px;
  max-width: 200px;
}
.ftab span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.x {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  color: var(--text-3);
}
.x:hover {
  background: var(--surface-3);
  color: var(--text);
}
.mod {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--info);
}
.crumb {
  padding: 5px 14px;
  font-size: 11.5px;
  color: var(--text-3);
  border-bottom: 1px solid var(--border);
  background: var(--surface-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.host {
  flex: 1;
  min-height: 0;
}
:deep(.search-hit) {
  background: var(--find-hit);
  border-radius: 2px;
}
:deep(.todo-line) {
  background: var(--todo-soft);
}
:deep(.todo-gutter) {
  background: var(--todo);
  width: 3px !important;
  margin-left: 3px;
}
</style>

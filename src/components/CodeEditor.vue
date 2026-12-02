<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import Icon from './Icon.vue'
import { monaco, modelFor } from '../editor/monaco'
import { store } from '../store'
import { updateFile, isModified } from '../runtime/container'
import { currentLesson, resetToStarter } from '../course/actions'
import { starterOf } from '../runtime/workspace'
import { results, setSelectionReader } from '../search'

const host = ref<HTMLDivElement>()
const editor = shallowRef<monaco.editor.IStandaloneCodeEditor>()
let decorations: monaco.editor.IEditorDecorationsCollection | undefined
const recent = ref<string[]>([])

function show(path: string) {
  if (!editor.value || !path) return
  const model = modelFor(path, store.files[path] ?? '')
  if (editor.value.getModel() !== model) editor.value.setModel(model)
  if (!recent.value.includes(path)) recent.value = [...recent.value, path].slice(-6)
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
function close(path: string) {
  recent.value = recent.value.filter((p) => p !== path)
  if (store.openPath === path && recent.value.length) store.openPath = recent.value.at(-1)!
}
function reset() {
  if (confirm(`Kembalikan ${fileName(store.openPath)} ke versi awal (starter)? Ctrl+Z bisa membatalkan.`))
    resetToStarter(store.openPath)
}
</script>

<template>
  <section class="pane editor-pane">
    <div class="pane-head file-tabs">
      <div class="tabs">
        <button
          v-for="p in recent"
          :key="p"
          class="tab ftab"
          :class="{ active: p === store.openPath }"
          :title="p"
          @click="store.openPath = p"
        >
          <span>{{ fileName(p) }}</span>
          <span v-if="isModified(p)" class="mod" />
          <span class="x" role="button" aria-label="Tutup tab" @click.stop="close(p)"><Icon name="close" :size="12" /></span>
        </button>
      </div>
      <div style="flex: 1" />
      <button
        class="btn btn-ghost btn-sm"
        :disabled="!isModified(store.openPath) || starterOf(store.openPath) === undefined"
        title="Kembalikan file ke versi starter"
        @click="reset"
      >
        <Icon name="undo" :size="14" /> Reset file
      </button>
    </div>
    <div class="crumb mono">{{ store.openPath.split('/').join('  ›  ') }}</div>
    <div ref="host" class="host" />
  </section>
</template>

<style scoped>
.editor-pane {
  height: 100%;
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

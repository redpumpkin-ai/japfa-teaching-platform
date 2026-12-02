<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from './Icon.vue'
import { monaco, languageOf } from '../editor/monaco'
import { store } from '../store'
import { solutionOf } from '../runtime/workspace'
import { applySolution } from '../course/actions'

const host = ref<HTMLDivElement>()
const path = store.solutionFor
let diff: monaco.editor.IStandaloneDiffEditor | undefined
const models: monaco.editor.ITextModel[] = []

onMounted(() => {
  diff = monaco.editor.createDiffEditor(host.value!, {
    readOnly: true,
    originalEditable: false,
    automaticLayout: true,
    renderSideBySide: true,
    minimap: { enabled: false },
    fontSize: 13,
    scrollBeyondLastLine: false,
  })
  // Plain highlighting for .vue here: the diff view is not part of the project.
  const lang = languageOf(path) === 'vue' ? 'vue-view' : languageOf(path)
  models.push(monaco.editor.createModel(store.files[path] ?? '', lang))
  models.push(monaco.editor.createModel(solutionOf(path) ?? '', lang))
  diff.setModel({ original: models[0]!, modified: models[1]! })
})
onBeforeUnmount(() => {
  diff?.dispose()
  models.forEach((m) => m.dispose())
})

const close = () => (store.solutionFor = '')
function apply() {
  if (confirm('Ganti kode Anda di file ini dengan solusi? (Ctrl+Z di editor bisa membatalkan)')) {
    applySolution(path)
    store.openPath = path
    close()
  }
}
</script>

<template>
  <div class="overlay" @click.self="close">
    <div class="modal" role="dialog" aria-label="Solusi">
      <header>
        <Icon name="eye" />
        <div>
          <strong>Bandingkan dengan solusi</strong>
          <span class="mono path">{{ path }}</span>
        </div>
        <div class="legend">
          <span><i class="sw yours" /> Kode Anda</span>
          <span><i class="sw sol" /> Solusi</span>
        </div>
        <button class="icon-btn" aria-label="Tutup" @click="close"><Icon name="close" /></button>
      </header>
      <div ref="host" class="diff" />
      <footer>
        <p>Gunakan solusi untuk mengejar ketertinggalan. Coba pahami dulu perbedaannya sebelum menerapkan.</p>
        <button class="btn" @click="close">Tutup</button>
        <button class="btn btn-primary" @click="apply"><Icon name="copy" :size="14" /> Terapkan solusi</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: var(--overlay);
  display: grid;
  place-items: center;
  padding: 32px;
}
.modal {
  width: min(1200px, 100%);
  height: min(780px, 100%);
  background: var(--surface);
  border-radius: 12px;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
}
header > div:first-of-type {
  display: flex;
  flex-direction: column;
}
.path {
  font-size: 12px;
  color: var(--text-3);
}
.legend {
  margin-left: auto;
  display: flex;
  gap: 14px;
  font-size: 12px;
  color: var(--text-2);
}
.sw {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 4px;
  vertical-align: -1px;
}
.sw.yours {
  background: var(--diff-del);
}
.sw.sol {
  background: var(--diff-add);
}
.diff {
  flex: 1;
  min-height: 0;
}
footer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--border);
  background: var(--surface-2);
}
footer p {
  flex: 1;
  margin: 0;
  font-size: 12.5px;
  color: var(--text-2);
}
</style>

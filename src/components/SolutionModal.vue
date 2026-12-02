<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { monaco, languageOf } from '../editor/monaco'
import { store } from '../store'
import { lockSolutions, solutionLock, solutionOf, unlockSolutions } from '../runtime/solutions'
import { applySolution } from '../course/actions'

const host = ref<HTMLDivElement>()
const path = store.solutionFor
let diff: monaco.editor.IStandaloneDiffEditor | undefined
const models: monaco.editor.ITextModel[] = []

function showDiff() {
  if (diff || !host.value) return
  diff = monaco.editor.createDiffEditor(host.value, {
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
}
function hideDiff() {
  diff?.dispose()
  diff = undefined
  models.splice(0).forEach((m) => m.dispose())
}
onMounted(() => (solutionLock.unlocked ? showDiff() : passwordInput.value?.focus()))
watch(
  () => solutionLock.unlocked,
  (open) => nextTick(() => (open ? showDiff() : hideDiff())),
)
onBeforeUnmount(hideDiff)

// Locked: the trainer's password decrypts the solutions in this browser.
const passwordInput = ref<HTMLInputElement>()
const password = ref('')
const wrong = ref(false)
const checking = ref(false)
async function unlock() {
  if (!password.value || checking.value) return
  checking.value = true
  wrong.value = !(await unlockSolutions(password.value))
  checking.value = false
  if (wrong.value) {
    password.value = ''
    passwordInput.value?.focus()
  }
}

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
        <div v-if="solutionLock.unlocked" class="legend">
          <span><i class="sw yours" /> Kode Anda</span>
          <span><i class="sw sol" /> Solusi</span>
        </div>
        <div v-else class="legend" />
        <button
          v-if="solutionLock.unlocked"
          class="icon-btn"
          title="Kunci lagi solusi di browser ini"
          aria-label="Kunci lagi solusi"
          @click="lockSolutions"
        >
          <Icon name="lock" />
        </button>
        <button class="icon-btn" aria-label="Tutup" @click="close"><Icon name="close" /></button>
      </header>
      <div v-show="solutionLock.unlocked" ref="host" class="diff" />
      <form v-if="!solutionLock.unlocked" class="locked" @submit.prevent="unlock">
        <div class="lock-ico"><Icon name="lock" :size="22" /></div>
        <strong>Solusi dikunci</strong>
        <p>Minta trainer membuka solusi untuk Anda. Setelah password dimasukkan, solusi tetap terbuka di browser ini.</p>
        <div class="pw" :class="{ wrong }">
          <input
            ref="passwordInput"
            v-model="password"
            type="password"
            placeholder="Password trainer"
            aria-label="Password trainer"
            autocomplete="off"
            @input="wrong = false"
          />
          <button class="btn btn-primary" type="submit" :disabled="!password || checking">
            <span v-if="checking" class="spinner" /> Buka solusi
          </button>
        </div>
        <p v-if="wrong" class="err" role="alert">Password salah.</p>
      </form>
      <footer>
        <p>Gunakan solusi untuk mengejar ketertinggalan. Coba pahami dulu perbedaannya sebelum menerapkan.</p>
        <button class="btn" @click="close">Tutup</button>
        <button class="btn btn-primary" :disabled="!solutionLock.unlocked" @click="apply"><Icon name="copy" :size="14" /> Terapkan solusi</button>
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
.locked {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  text-align: center;
}
.lock-ico {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--warn-soft);
  color: var(--warn);
}
.locked strong {
  font-size: 16px;
}
.locked p {
  max-width: 420px;
  margin: 0;
  font-size: 13px;
  color: var(--text-2);
  line-height: 1.6;
}
.pw {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.pw input {
  width: 240px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 13px;
}
.pw input:focus {
  outline: none;
  border-color: var(--brand);
}
.pw.wrong input {
  border-color: var(--fail);
}
.locked .err {
  color: var(--fail);
  font-weight: 600;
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

<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import WebviewPane from './WebviewPane.vue'
import ApiTester from './ApiTester.vue'
import AutoTestPane from './AutoTestPane.vue'
import TerminalPane from './TerminalPane.vue'
import ApiStatusBanner from './ApiStatusBanner.vue'
import { store, type RightTab } from '../store'

const tabs: { key: RightTab; label: string; icon: string }[] = [
  { key: 'preview', label: 'Webview', icon: 'globe' },
  { key: 'api', label: 'API Tester', icon: 'send' },
  { key: 'tests', label: 'AutoTest', icon: 'flask' },
  { key: 'terminal', label: 'Terminal', icon: 'terminal' },
]
const testBadge = computed(() => {
  const r = store.testRun
  if (!r || r.running || !r.total) return null
  return { ok: r.passed === r.total, text: `${r.passed}/${r.total}` }
})
const elapsed = (ms?: number) => (ms ? (ms / 1000).toFixed(1) + 's' : '')
</script>

<template>
  <section class="pane right">
    <div class="pane-head">
      <div class="tabs">
        <button
          v-for="t in tabs"
          :key="t.key"
          class="tab"
          :class="{ active: store.rightTab === t.key }"
          :title="t.label"
          :aria-label="t.label"
          @click="store.rightTab = t.key"
        >
          <Icon :name="t.icon" :size="15" /> <span class="tab-label">{{ t.label }}</span>
          <span v-if="t.key === 'tests' && store.testRun?.running" class="spinner" style="width: 11px; height: 11px; color: var(--info)" />
          <span v-else-if="t.key === 'tests' && testBadge" class="badge" :class="testBadge.ok ? 'badge-pass' : 'badge-fail'">
            {{ testBadge.text }}
          </span>
        </button>
      </div>
    </div>
    <ApiStatusBanner v-if="store.rightTab === 'preview' || store.rightTab === 'api'" />
    <div class="body">
      <div v-if="!store.boot.ready && store.rightTab !== 'terminal'" class="boot">
        <div class="boot-card">
          <h3>Menyiapkan lingkungan coding Anda</h3>
          <p>
            Semua berjalan di browser ini: Node.js, Express, Vite, dan SQLite milik Anda sendiri.
            Tidak perlu install apa pun. Sambil menunggu, silakan baca instruksi latihan di kiri.
          </p>
          <ol>
            <li v-for="s in store.boot.steps" :key="s.key" :class="s.status">
              <span class="st">
                <span v-if="s.status === 'running'" class="spinner" />
                <Icon v-else-if="s.status === 'done'" name="check-circle" :size="17" />
                <Icon v-else-if="s.status === 'error'" name="x-circle" :size="17" />
                <Icon v-else name="circle" :size="17" />
              </span>
              <span class="lbl">{{ s.label }}</span>
              <span class="mono ms">{{ elapsed(s.ms) }}</span>
            </li>
          </ol>
          <div v-if="store.boot.error" class="err">
            <strong>{{ store.boot.error }}</strong>
            <button class="btn btn-sm" @click="store.rightTab = 'terminal'">Lihat log</button>
          </div>
          <button v-else class="btn btn-ghost btn-sm" @click="store.rightTab = 'terminal'">
            <Icon name="terminal" :size="14" /> Lihat proses di Terminal
          </button>
        </div>
      </div>
      <WebviewPane v-show="store.boot.ready && store.rightTab === 'preview'" />
      <ApiTester v-show="store.boot.ready && store.rightTab === 'api'" />
      <AutoTestPane v-show="store.boot.ready && store.rightTab === 'tests'" />
      <TerminalPane v-show="store.rightTab === 'terminal'" />
    </div>
  </section>
</template>

<style scoped>
.right {
  height: 100%;
  container: rightpanel / inline-size;
}
.right .tab {
  white-space: nowrap;
}
/* Narrow panel: tabs become icon-only (label stays as tooltip / aria-label). */
@container rightpanel (max-width: 480px) {
  .tab-label {
    display: none;
  }
}
.body {
  flex: 1;
  min-height: 0;
  position: relative;
}
.body > :not(.boot) {
  height: 100%;
}
.boot {
  height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--surface-2);
}
.boot-card {
  max-width: 440px;
  width: 100%;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 22px 22px 16px;
  box-shadow: var(--shadow);
}
.boot-card h3 {
  margin: 0 0 6px;
  font-size: 16px;
}
.boot-card p {
  margin: 0 0 16px;
  color: var(--text-2);
  font-size: 13px;
}
ol {
  list-style: none;
  padding: 0;
  margin: 0 0 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
li {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--text-3);
}
li.running {
  color: var(--info);
  font-weight: 600;
}
li.done {
  color: var(--text);
}
li.done .st {
  color: var(--pass);
}
li.error {
  color: var(--fail);
}
.st {
  width: 18px;
  display: grid;
  place-items: center;
}
.lbl {
  flex: 1;
}
.ms {
  font-size: 11.5px;
  color: var(--text-3);
}
.err {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--fail);
  font-size: 13px;
  margin-bottom: 6px;
}
</style>

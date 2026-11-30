<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { store } from '../store'
import { onLog, readLog, type LogChannel } from '../runtime/logs'
import { spawnShell, startApi } from '../runtime/container'

type Tab = 'shell' | LogChannel
const tabs: { key: Tab; label: string }[] = [
  { key: 'api', label: 'API' },
  { key: 'web', label: 'Web' },
  { key: 'tests', label: 'Tests' },
  { key: 'shell', label: 'Shell' },
  { key: 'setup', label: 'Setup' },
]
const active = ref<Tab>('api')
const hosts = reactive<Partial<Record<Tab, HTMLDivElement>>>({})
const terms = new Map<Tab, { term: Terminal; fit: FitAddon }>()
let shellStarted = false

function ensure(tab: Tab) {
  if (terms.has(tab) || !hosts[tab]) return terms.get(tab)
  const term = new Terminal({
    fontFamily: "'Cascadia Code', Consolas, monospace",
    fontSize: 12.5,
    convertEol: tab !== 'shell',
    cursorBlink: tab === 'shell',
    disableStdin: tab !== 'shell',
    theme: { background: '#141a21', foreground: '#d6dee6', cursor: '#d6dee6' },
    scrollback: 5000,
  })
  const fit = new FitAddon()
  term.loadAddon(fit)
  term.open(hosts[tab]!)
  fit.fit()
  if (tab !== 'shell') term.write(readLog(tab))
  terms.set(tab, { term, fit })
  return terms.get(tab)
}

async function startShell() {
  const t = ensure('shell')
  if (!t || shellStarted || !store.boot.ready) return
  shellStarted = true
  const proc = await spawnShell(t.term.cols, t.term.rows)
  proc.output.pipeTo(new WritableStream({ write: (d) => t.term.write(d) }))
  const input = proc.input.getWriter()
  t.term.onData((d) => input.write(d))
  t.term.onResize(({ cols, rows }) => proc.resize({ cols, rows }))
}

async function show(tab: Tab) {
  active.value = tab
  await nextTick()
  const t = ensure(tab)
  t?.fit.fit()
  if (tab === 'shell') startShell()
}

const off = onLog((channel, chunk) => terms.get(channel)?.term.write(chunk))
const ro = new ResizeObserver(() => terms.get(active.value)?.fit.fit())
const root = ref<HTMLDivElement>()
onMounted(() => {
  show(active.value)
  if (root.value) ro.observe(root.value)
})
onBeforeUnmount(() => {
  off()
  ro.disconnect()
  terms.forEach(({ term }) => term.dispose())
})
watch(
  () => store.boot.ready,
  (r) => r && active.value === 'shell' && startShell(),
)
watch(
  () => store.testRun?.running,
  (running) => running && store.rightTab === 'terminal' && show('tests'),
)
</script>

<template>
  <div ref="root" class="terminal">
    <div class="sub">
      <button
        v-for="t in tabs"
        :key="t.key"
        class="subtab"
        :class="{ active: active === t.key }"
        @click="show(t.key)"
      >
        {{ t.label }}
        <span v-if="t.key === 'api'" class="led" :class="{ on: store.apiUp }" />
      </button>
      <div style="flex: 1" />
      <button v-if="active === 'api'" class="btn btn-sm restart" :disabled="!store.boot.ready" @click="startApi()">
        Restart API
      </button>
    </div>
    <div class="screens">
      <div v-for="t in tabs" :key="t.key" v-show="active === t.key" :ref="(el) => (hosts[t.key] = el as HTMLDivElement)" class="screen" />
    </div>
  </div>
</template>

<style scoped>
.terminal {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #141a21;
}
.sub {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  background: #0f141a;
}
.subtab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: 5px;
  background: none;
  color: #93a1ae;
  font-size: 12px;
  font-weight: 600;
}
.subtab.active {
  background: #222b35;
  color: #e9eef3;
}
.led {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #d6453d;
}
.led.on {
  background: #23a55a;
}
.restart {
  background: #222b35;
  border-color: #2d3845;
  color: #d6dee6;
}
.screens {
  flex: 1;
  min-height: 0;
  position: relative;
}
.screen {
  position: absolute;
  inset: 6px 4px 4px 10px;
}
</style>

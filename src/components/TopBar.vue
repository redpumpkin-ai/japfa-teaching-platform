<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'
import { store } from '../store'
import { lessons, playableLessons } from '../course/lessons'
import { currentLesson, isDone, openLesson } from '../course/actions'
import { resetDatabase } from '../runtime/container'
import { storage } from '../runtime/storage'
import { isDark, toggleTheme } from '../theme'

const menuOpen = ref(false)
const moreOpen = ref(false)
const doneCount = computed(() => playableLessons.filter((l) => isDone(l.id)).length)

const groups = computed(() => {
  const out: { label: string; items: typeof lessons }[] = []
  for (const l of lessons) {
    const label = `Day ${l.day} · ${l.track === 'backend' ? 'Backend' : 'Frontend'}`
    let g = out.find((x) => x.label === label)
    if (!g) out.push((g = { label, items: [] }))
    g.items.push(l)
  }
  return out
})

const status = computed(() => {
  if (store.boot.error) return { tone: 'fail', text: 'Runtime error' }
  if (!store.boot.ready) {
    const step = store.boot.steps.find((s) => s.status === 'running')
    return { tone: 'busy', text: step ? step.label.split(' (')[0] : 'Menyiapkan…' }
  }
  if (store.api.state === 'crashed') return { tone: 'warn', text: 'API error · lihat detail' }
  if (store.api.state === 'starting' || !store.apiUp) return { tone: 'busy', text: 'API restart…' }
  return { tone: 'ok', text: 'Runtime siap' }
})

function pick(id: string) {
  openLesson(id)
  menuOpen.value = false
}
async function doResetDb() {
  moreOpen.value = false
  if (confirm('Reset database ke data awal (seed)? Item yang Anda buat akan hilang.')) await resetDatabase()
}
async function doResetAll() {
  moreOpen.value = false
  if (
    confirm(
      'Hapus SEMUA progres, kode, dan database Anda di browser ini lalu mulai dari awal? Tindakan ini tidak bisa dibatalkan.',
    )
  ) {
    await storage.clearAll()
    location.reload()
  }
}
</script>

<template>
  <header class="topbar">
    <div class="brand">
      <div class="logo">SF</div>
      <div class="brand-text">
        <strong>StockFlow Lab</strong>
        <span>JAPFA Developer Workshop</span>
      </div>
    </div>

    <div class="lesson-switch">
      <button class="switch-btn" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
        <Icon name="list" />
        <template v-if="currentLesson()">
          <span class="mono sw-id">{{ currentLesson()!.id }}</span>
          <span class="sw-title">{{ currentLesson()!.concept }}</span>
        </template>
        <Icon name="chevron-down" :size="14" />
      </button>
      <div v-if="menuOpen" class="backdrop" @click="menuOpen = false" />
      <div v-if="menuOpen" class="menu lesson-menu">
        <div v-for="g in groups" :key="g.label" class="menu-group">
          <div class="menu-label">{{ g.label }}</div>
          <button
            v-for="l in g.items"
            :key="l.id"
            class="menu-item"
            :class="{ active: l.id === store.lessonId, upcoming: l.upcoming }"
            :disabled="l.upcoming"
            @click="pick(l.id)"
          >
            <span class="state">
              <Icon v-if="l.upcoming" name="lock" :size="14" />
              <Icon v-else-if="isDone(l.id)" name="check-circle" :size="15" class="ok" />
              <Icon v-else name="circle" :size="15" />
            </span>
            <span class="mono mi-id">{{ l.id.replace('TODO-', '') }}</span>
            <span class="mi-title">{{ l.concept }}</span>
            <span v-if="l.upcoming" class="mi-soon">segera</span>
          </button>
        </div>
      </div>
    </div>

    <div class="progress" :title="`${doneCount} dari ${playableLessons.length} latihan selesai`">
      <div class="bar"><div class="fill" :style="{ width: (doneCount / playableLessons.length) * 100 + '%' }" /></div>
      <span>{{ doneCount }}/{{ playableLessons.length }}</span>
    </div>

    <div class="spacer" />

    <div
      class="status"
      :class="status.tone"
      :role="status.tone === 'warn' ? 'button' : undefined"
      @click="status.tone === 'warn' && (store.rightTab = 'api')"
    >
      <span v-if="status.tone === 'busy'" class="spinner" />
      <span v-else class="dot" />
      {{ status.text }}
    </div>

    <button
      class="icon-btn"
      :title="isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'"
      :aria-label="isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'"
      @click="toggleTheme"
    >
      <Icon :name="isDark ? 'sun' : 'moon'" />
    </button>

    <div class="more">
      <button class="icon-btn" aria-label="Menu lainnya" @click="moreOpen = !moreOpen">
        <Icon name="more" />
      </button>
      <div v-if="moreOpen" class="backdrop" @click="moreOpen = false" />
      <div v-if="moreOpen" class="menu more-menu">
        <button class="menu-item" :disabled="!store.boot.ready" @click="doResetDb">
          <Icon name="database" /> Reset database ke seed
        </button>
        <button class="menu-item danger" @click="doResetAll">
          <Icon name="undo" /> Mulai ulang dari awal
        </button>
      </div>
    </div>
  </header>
</template>

<style scoped>
.topbar {
  height: 56px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.logo {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  background: var(--brand);
  color: var(--on-brand);
  font-weight: 800;
  font-size: 13px;
  letter-spacing: 0.5px;
}
.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}
.brand-text strong {
  font-size: 14px;
}
.brand-text span {
  font-size: 11.5px;
  color: var(--text-3);
}
.lesson-switch,
.more {
  position: relative;
}
.switch-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  max-width: 420px;
}
.switch-btn:hover {
  background: var(--surface-3);
}
.sw-id {
  font-size: 12px;
  color: var(--brand-strong);
  font-weight: 600;
}
.sw-title {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
}
.menu {
  position: absolute;
  top: calc(100% + 6px);
  z-index: 50;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow-lg);
  padding: 6px;
}
.lesson-menu {
  left: 0;
  width: 380px;
  max-height: 70vh;
  overflow: auto;
}
.more-menu {
  right: 0;
  width: 240px;
}
.menu-label {
  padding: 8px 8px 4px;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-3);
}
.menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  text-align: left;
  font-size: 13px;
}
.menu-item:hover:not(:disabled) {
  background: var(--surface-3);
}
.menu-item.active {
  background: var(--brand-soft);
}
.menu-item.upcoming {
  opacity: 0.6;
}
.menu-item.danger {
  color: var(--fail);
}
.state {
  display: grid;
  color: var(--text-3);
}
.state .ok {
  color: var(--pass);
}
.mi-id {
  font-size: 11.5px;
  color: var(--text-2);
  width: 74px;
  flex: none;
}
.mi-title {
  flex: 1;
}
.mi-soon {
  font-size: 11px;
  color: var(--text-3);
}
.progress {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-2);
  font-weight: 600;
}
.bar {
  width: 96px;
  height: 6px;
  border-radius: 999px;
  background: var(--surface-3);
  overflow: hidden;
}
.fill {
  height: 100%;
  background: var(--pass);
  transition: width 0.3s;
}
.spacer {
  flex: 1;
}
.status {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--text-2);
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--surface-2);
  border: 1px solid var(--border);
}
.status .dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-3);
}
.status.ok .dot {
  background: var(--pass);
}
.status.warn {
  cursor: pointer;
  color: var(--warn);
}
.status.warn .dot {
  background: var(--warn);
}
.status.fail {
  color: var(--fail);
}
.status.fail .dot {
  background: var(--fail);
}
.status.busy {
  color: var(--info);
}
</style>

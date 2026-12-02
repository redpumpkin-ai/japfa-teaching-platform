<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { marked } from 'marked'
import Icon from './Icon.vue'
import { store } from '../store'
import { solutionLock } from '../runtime/solutions'
import {
  currentLesson,
  isDone,
  markDone,
  neighbour,
  openLesson,
  progressOf,
  runTestsFor,
  toggleItem,
} from '../course/actions'

const lesson = computed(() => currentLesson())
const showHint = ref(false)
watch(
  () => store.lessonId,
  () => (showHint.value = false),
)

const md = (s: string) => marked.parse(s.trim(), { async: false }) as string
const inline = (s: string) => marked.parseInline(s, { async: false }) as string

const running = computed(
  () => store.testRun?.running && store.testRun.lessonId === lesson.value?.id,
)
const lastRun = computed(() => (lesson.value ? store.progress[lesson.value.id]?.lastRun : undefined))
const checked = (list: 'steps' | 'verify', i: number) =>
  !!(lesson.value && progressOf(lesson.value.id)[list]?.[i])
const verifyComplete = computed(
  () => !!lesson.value?.verify?.every((_, i) => checked('verify', i)),
)
const prev = computed(() => lesson.value && neighbour(lesson.value, -1))
const next = computed(() => lesson.value && neighbour(lesson.value, 1))
</script>

<template>
  <!-- Minimized: a thin rail that keeps the essentials one click away. -->
  <section v-if="lesson && store.lessonCollapsed" class="pane rail">
    <button
      class="icon-btn"
      title="Tampilkan panel soal"
      aria-label="Tampilkan panel soal"
      @click="store.lessonCollapsed = false"
    >
      <Icon name="panel-open" :size="18" />
    </button>
    <span class="rail-state" :class="{ ok: isDone(lesson.id) }" :title="isDone(lesson.id) ? 'Selesai' : 'Belum selesai'">
      <Icon :name="isDone(lesson.id) ? 'check-circle' : 'circle'" :size="17" />
    </span>
    <button class="rail-id mono" title="Tampilkan panel soal" @click="store.lessonCollapsed = false">
      {{ lesson.id.replace('TODO-', '') }} · {{ lesson.concept }}
    </button>
    <div class="rail-actions">
      <button
        v-if="lesson.check?.type === 'test'"
        class="icon-btn run"
        :disabled="!store.boot.ready || running"
        title="Run Tests"
        aria-label="Run Tests"
        @click="runTestsFor(lesson)"
      >
        <span v-if="running" class="spinner" />
        <Icon v-else name="play" :size="14" />
      </button>
      <button class="icon-btn" :disabled="!prev" title="Latihan sebelumnya" aria-label="Latihan sebelumnya" @click="prev && openLesson(prev.id)">
        <Icon name="chevron-up" />
      </button>
      <button class="icon-btn" :disabled="!next" title="Latihan berikutnya" aria-label="Latihan berikutnya" @click="next && openLesson(next.id)">
        <Icon name="chevron-down" />
      </button>
    </div>
  </section>

  <section v-else-if="lesson" class="pane lesson">
    <div class="pane-head lesson-head">
      <span class="pane-title">Soal</span>
      <div style="flex: 1" />
      <button
        class="icon-btn"
        title="Sembunyikan panel soal"
        aria-label="Sembunyikan panel soal"
        @click="store.lessonCollapsed = true"
      >
        <Icon name="panel-close" :size="18" />
      </button>
    </div>
    <div class="lesson-scroll">
      <div class="meta">
        <span class="chip" :class="`chip-${lesson.track}`">
          Day {{ lesson.day }} · {{ lesson.track === 'backend' ? 'Backend' : 'Frontend' }}
        </span>
        <span class="mono lesson-id">{{ lesson.id }}</span>
        <span v-if="isDone(lesson.id)" class="chip done-chip"><Icon name="check" :size="12" /> Selesai</span>
      </div>
      <h1>{{ lesson.title }}</h1>
      <p class="concept">Konsep: <strong>{{ lesson.concept }}</strong></p>

      <div class="files">
        <button
          v-for="f in lesson.files"
          :key="f"
          class="file-link"
          :class="{ active: store.openPath === f }"
          @click="store.openPath = f"
        >
          <Icon name="file" :size="14" />
          <span class="mono">{{ f }}</span>
        </button>
      </div>

      <div class="prose brief" v-html="md(lesson.brief ?? '')" />

      <h2>Langkah pengerjaan</h2>
      <ol class="checklist">
        <li v-for="(s, i) in lesson.steps" :key="i" :class="{ ticked: checked('steps', i) }">
          <button
            class="tick"
            :aria-pressed="checked('steps', i)"
            :aria-label="`Tandai langkah ${i + 1}`"
            @click="toggleItem(lesson, 'steps', i)"
          >
            <Icon v-if="checked('steps', i)" name="check" :size="12" />
            <span v-else>{{ i + 1 }}</span>
          </button>
          <span class="prose" v-html="inline(s)" />
        </li>
      </ol>

      <h2>
        {{ lesson.check?.type === 'test' ? 'Cara memastikan' : 'Cek hasilnya di Webview' }}
      </h2>
      <ul class="checklist verify">
        <li v-for="(v, i) in lesson.verify" :key="i" :class="{ ticked: checked('verify', i) }">
          <button
            class="tick square"
            :aria-pressed="checked('verify', i)"
            :aria-label="`Centang verifikasi ${i + 1}`"
            @click="toggleItem(lesson, 'verify', i)"
          >
            <Icon v-if="checked('verify', i)" name="check" :size="12" />
          </button>
          <span class="prose" v-html="inline(v)" />
        </li>
      </ul>

      <div v-if="lesson.hint" class="hint">
        <button class="hint-toggle" @click="showHint = !showHint">
          <Icon name="bulb" /> {{ showHint ? 'Sembunyikan hint' : 'Butuh petunjuk?' }}
        </button>
        <p v-if="showHint" class="prose" v-html="inline(lesson.hint)" />
      </div>
    </div>

    <footer class="actions">
      <div class="primary-row">
        <template v-if="lesson.check?.type === 'test'">
          <button class="btn btn-run grow" :disabled="!store.boot.ready || running" @click="runTestsFor(lesson)">
            <span v-if="running" class="spinner" />
            <Icon v-else name="play" :size="14" />
            {{ running ? 'Menjalankan tes…' : 'Run Tests' }}
          </button>
        </template>
        <template v-else>
          <button
            v-if="!isDone(lesson.id)"
            class="btn btn-primary grow"
            :disabled="!verifyComplete"
            :title="verifyComplete ? '' : 'Centang semua poin verifikasi terlebih dahulu'"
            @click="markDone(lesson)"
          >
            <Icon name="check" /> Tandai selesai
          </button>
          <button v-else class="btn grow" @click="markDone(lesson, false)">
            <Icon name="undo" /> Batalkan selesai
          </button>
        </template>
        <button
          class="btn"
          :title="solutionLock.unlocked ? 'Bandingkan kode Anda dengan solusi' : 'Solusi dikunci: perlu password trainer'"
          @click="store.solutionFor = lesson.files[0]!"
        >
          <Icon :name="solutionLock.unlocked ? 'eye' : 'lock'" /> Solusi
        </button>
      </div>
      <p v-if="lesson.check?.type === 'test' && lastRun" class="last-run">
        Terakhir: <strong :class="lastRun.passed === lastRun.total ? 'ok' : 'bad'">{{ lastRun.passed }} dari {{ lastRun.total }}</strong> tes lolos
      </p>
      <div class="nav">
        <button class="btn btn-ghost btn-sm" :disabled="!prev" @click="prev && openLesson(prev.id)">
          <Icon name="chevron-left" :size="14" /> Sebelumnya
        </button>
        <button
          class="btn btn-sm"
          :class="{ 'btn-primary': isDone(lesson.id) }"
          :disabled="!next"
          @click="next && openLesson(next.id)"
        >
          Berikutnya <Icon name="chevron-right" :size="14" />
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.lesson {
  height: 100%;
}
.lesson-head {
  height: 38px;
}
.rail {
  height: 100%;
  align-items: center;
  padding: 6px 0;
  gap: 8px;
}
.rail-state {
  color: var(--text-3);
  display: grid;
}
.rail-state.ok {
  color: var(--pass);
}
.rail-id {
  flex: 1;
  min-height: 0;
  writing-mode: vertical-rl;
  border: 0;
  background: none;
  padding: 4px 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rail-id:hover {
  color: var(--brand-strong);
}
.rail-actions {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.rail .run {
  background: var(--run);
  color: var(--on-run);
}
.rail .run:hover:not(:disabled) {
  background: var(--run-strong);
  color: var(--on-run);
}
.lesson-scroll {
  flex: 1;
  overflow: auto;
  padding: 16px 18px 8px;
}
.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.lesson-id {
  font-size: 12px;
  color: var(--text-3);
}
.done-chip {
  background: var(--pass-soft);
  color: var(--pass);
}
h1 {
  font-size: 19px;
  line-height: 1.3;
  margin: 10px 0 2px;
}
.concept {
  margin: 0 0 12px;
  color: var(--text-2);
  font-size: 13px;
}
h2 {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-3);
  margin: 18px 0 8px;
}
.files {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 14px;
}
.file-link {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 12px;
  text-align: left;
  color: var(--text-2);
}
.file-link.active {
  border-style: solid;
  border-color: var(--brand);
  color: var(--brand-strong);
  background: var(--brand-soft);
}
.brief {
  font-size: 13.5px;
  color: var(--text);
}
.checklist {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.checklist li {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  font-size: 13px;
}
.checklist li.ticked > .prose {
  color: var(--text-3);
}
.tick {
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--border-strong);
  background: var(--surface);
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-2);
  margin-top: -1px;
}
.tick.square {
  border-radius: 6px;
}
.ticked .tick {
  background: var(--pass);
  border-color: var(--pass);
  color: var(--on-run);
}
.hint {
  margin-top: 16px;
  padding: 10px 12px;
  border-radius: var(--radius);
  background: var(--warn-soft);
  font-size: 13px;
}
.hint-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: none;
  padding: 0;
  color: var(--warn);
  font-weight: 600;
}
.hint p {
  margin: 8px 0 0;
}
.actions {
  border-top: 1px solid var(--border);
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--surface-2);
}
.primary-row {
  display: flex;
  gap: 8px;
}
.grow {
  flex: 1;
  justify-content: center;
  height: 36px;
}
.primary-row .btn:not(.grow) {
  height: 36px;
}
.last-run {
  margin: -2px 0 0;
  font-size: 12px;
  color: var(--text-2);
}
.last-run .ok {
  color: var(--pass);
}
.last-run .bad {
  color: var(--fail);
}
.nav {
  display: flex;
  justify-content: space-between;
}
</style>

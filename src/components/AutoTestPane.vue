<script setup lang="ts">
import { computed, reactive } from 'vue'
import Icon from './Icon.vue'
import { store } from '../store'
import { currentLesson, runTestsFor } from '../course/actions'

const run = computed(() => store.testRun)
const lesson = computed(() => currentLesson())
const expanded = reactive(new Set<string>())
const toggle = (k: string) => (expanded.has(k) ? expanded.delete(k) : expanded.add(k))
const groupScore = (g: { cases: { status: string }[] }) =>
  `${g.cases.filter((c) => c.status === 'passed').length} of ${g.cases.length}`
const allPassed = computed(() => !!run.value && run.value.total > 0 && run.value.passed === run.value.total)
const seconds = (ms?: number) => (ms ? (ms / 1000).toFixed(1) + 's' : '')
// Human label for a describe() title such as "TODO-D2-BE-02 getItemController".
const groupLabel = (t: string) => t.replace(/^TODO-D\d-(BE|FE)-\d+\s*/, '') || t
</script>

<template>
  <div class="autotest">
    <div v-if="lesson?.check?.type !== 'test' && !run" class="empty">
      <div>
        <Icon name="flask" :size="22" />
        <p>
          Latihan ini dicek langsung di aplikasi (tab <b>Webview</b>),<br />bukan dengan tes otomatis.
        </p>
      </div>
    </div>

    <div v-else-if="!run" class="empty">
      <div>
        <Icon name="flask" :size="22" />
        <p>Klik <b>Run Tests</b> untuk menjalankan AutoTest<br />{{ lesson?.id }} terhadap kode Anda.</p>
        <button class="btn btn-run" :disabled="!store.boot.ready" @click="lesson && runTestsFor(lesson)">
          <Icon name="play" :size="13" /> Run Tests
        </button>
      </div>
    </div>

    <template v-else>
      <div class="sheet">
        <div class="sheet-head">
          <span v-if="run.running" class="spinner big" />
          <Icon v-else :name="allPassed ? 'check-circle' : 'x-circle'" :size="22" :class="allPassed ? 'pass' : 'fail'" />
          <div class="titles">
            <h3>AutoTest result</h3>
            <span class="mono sub">{{ run.lessonId }}</span>
          </div>
          <div class="spacer" />
          <span v-if="!run.running" class="score" :class="allPassed ? 'pass' : 'fail'">
            {{ run.passed }} of {{ run.total }}
          </span>
          <span class="time mono">{{ run.running ? 'running…' : seconds(run.durationMs) }}</span>
        </div>

        <div v-if="allPassed" class="banner">
          <Icon name="sparkle" /> Semua tes lolos. Latihan ini otomatis ditandai selesai.
        </div>

        <div v-if="run.running" class="running">
          Menjalankan <span class="mono">vitest</span> di runtime Anda… output lengkap ada di Terminal → Tests.
        </div>

        <div v-if="run.loadError && !run.running" class="load-error">
          <strong>Tes gagal dimuat</strong>
          <pre class="mono">{{ run.loadError }}</pre>
        </div>

        <section v-for="g in run.groups" :key="g.title" class="group">
          <div class="group-head">
            <span>{{ groupLabel(g.title) }}</span>
            <span class="mono gscore">{{ groupScore(g) }}</span>
          </div>
          <div v-for="(c, i) in g.cases" :key="i" class="case">
            <button class="case-row" :disabled="!c.failure" @click="toggle(g.title + i)">
              <Icon
                :name="c.failure ? (expanded.has(g.title + i) ? 'chevron-down' : 'chevron-right') : 'dot'"
                :size="13"
                class="chev"
              />
              <Icon
                :name="c.status === 'passed' ? 'check-circle' : c.status === 'failed' ? 'x-circle' : 'circle'"
                :size="17"
                :class="c.status === 'passed' ? 'pass' : c.status === 'failed' ? 'fail' : 'muted'"
              />
              <span class="case-title">{{ c.title }}</span>
              <span class="mono ms">{{ c.duration ? Math.round(c.duration) + 'ms' : '' }}</span>
            </button>
            <pre v-if="c.failure && expanded.has(g.title + i)" class="failure mono">{{ c.failure }}</pre>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.autotest {
  height: 100%;
  overflow: auto;
  background: var(--surface-2);
}
.empty p {
  margin: 8px 0 12px;
  line-height: 1.6;
}
.sheet {
  margin: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}
.sheet-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  background: var(--surface-3);
  border-bottom: 1px solid var(--border);
}
.titles h3 {
  margin: 0;
  font-size: 17px;
}
.sub {
  font-size: 11.5px;
  color: var(--text-3);
}
.spacer {
  flex: 1;
}
.score {
  font-weight: 700;
  font-size: 13px;
  padding: 3px 10px;
  border-radius: 999px;
}
.score.pass {
  background: var(--pass-soft);
}
.score.fail {
  background: var(--fail-soft);
}
.time {
  font-size: 13px;
  color: var(--text-2);
}
.pass {
  color: var(--pass);
}
.fail {
  color: var(--fail);
}
.muted {
  color: var(--text-3);
}
.big {
  width: 20px;
  height: 20px;
  color: var(--info);
}
.banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: var(--pass-soft);
  color: var(--pass);
  font-weight: 600;
  font-size: 13px;
}
.running {
  padding: 12px 16px;
  font-size: 13px;
  color: var(--text-2);
}
.load-error {
  padding: 12px 16px;
  color: var(--fail);
  font-size: 13px;
}
.load-error pre {
  white-space: pre-wrap;
  color: var(--text);
  background: var(--fail-soft);
  padding: 10px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  max-height: 260px;
  overflow: auto;
}
.group-head {
  display: flex;
  justify-content: space-between;
  padding: 10px 16px;
  background: var(--surface-2);
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  font-weight: 600;
  font-size: 13.5px;
  color: var(--text-2);
}
.gscore {
  font-size: 12.5px;
  font-weight: 500;
}
.case + .case {
  border-top: 1px solid var(--border);
}
.case-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px 9px 10px;
  border: 0;
  background: var(--surface);
  text-align: left;
  font-size: 13.5px;
}
.case-row:disabled {
  cursor: default;
  opacity: 1;
}
.case-row:hover:not(:disabled) {
  background: var(--surface-2);
}
.chev {
  color: var(--text-3);
}
.case-title {
  flex: 1;
  font-weight: 500;
}
.ms {
  font-size: 11.5px;
  color: var(--text-3);
}
.failure {
  margin: 0;
  padding: 10px 16px 12px 46px;
  font-size: 12px;
  white-space: pre-wrap;
  background: var(--fail-soft);
  color: var(--fail-text);
  border-top: 1px solid var(--fail-line);
}
</style>

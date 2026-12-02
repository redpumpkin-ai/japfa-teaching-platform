<script setup lang="ts">
import { nextTick, onMounted, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { store } from '../store'
import {
  dismissed,
  replaceAll,
  replaceInFile,
  replaceOne,
  replacementFor,
  revealMatch,
  search,
  searchError,
  totals,
  visibleResults,
  type SearchMatch,
} from '../search'

const input = ref<HTMLTextAreaElement>()
const collapsed = reactive(new Set<string>())
watch(() => search.query, () => collapsed.clear())

const focusInput = () =>
  nextTick(() => {
    input.value?.focus()
    input.value?.select()
  })
onMounted(focusInput)
watch(() => search.focusTick, focusInput)

const fileName = (p: string) => p.split('/').pop()
const dirName = (p: string) => p.split('/').slice(0, -1).join('/')

// Preview like VS Code: a little context before the match, the rest of the line after it.
const lead = (m: SearchMatch) => {
  const t = m.before.replace(/^\s+/, '')
  return t.length > 24 ? '…' + t.slice(-24) : t
}

function toggleFile(path: string) {
  collapsed.has(path) ? collapsed.delete(path) : collapsed.add(path)
}
function collapseAll() {
  if (collapsed.size) collapsed.clear()
  else visibleResults.value.forEach((r) => collapsed.add(r.path))
}
function clearSearch() {
  search.query = ''
  search.replace = ''
  focusInput()
}
// Enter keeps the newline out of the single-line inputs.
const blockEnter = (e: KeyboardEvent) => e.key === 'Enter' && e.preventDefault()
</script>

<template>
  <div class="search-view">
    <div class="form">
      <button
        class="icon-btn toggle-replace"
        :title="search.showReplace ? 'Sembunyikan Replace' : 'Tampilkan Replace'"
        :aria-label="search.showReplace ? 'Sembunyikan Replace' : 'Tampilkan Replace'"
        :aria-expanded="search.showReplace"
        @click="search.showReplace = !search.showReplace"
      >
        <Icon :name="search.showReplace ? 'chevron-down' : 'chevron-right'" :size="14" />
      </button>
      <div class="fields">
        <div class="field" :class="{ invalid: searchError }">
          <textarea
            ref="input"
            v-model="search.query"
            rows="1"
            placeholder="Search"
            aria-label="Search"
            spellcheck="false"
            @keydown="blockEnter"
          />
          <div class="opts">
            <button
              class="opt"
              :class="{ on: search.matchCase }"
              title="Match Case"
              aria-label="Match Case"
              :aria-pressed="search.matchCase"
              @click="search.matchCase = !search.matchCase"
            >
              Aa
            </button>
            <button
              class="opt word"
              :class="{ on: search.wholeWord }"
              title="Match Whole Word"
              aria-label="Match Whole Word"
              :aria-pressed="search.wholeWord"
              @click="search.wholeWord = !search.wholeWord"
            >
              ab
            </button>
            <button
              class="opt"
              :class="{ on: search.regex }"
              title="Use Regular Expression"
              aria-label="Use Regular Expression"
              :aria-pressed="search.regex"
              @click="search.regex = !search.regex"
            >
              .*
            </button>
          </div>
        </div>
        <p v-if="searchError" class="error">{{ searchError }}</p>

        <div v-if="search.showReplace" class="replace-row">
          <div class="field">
            <textarea
              v-model="search.replace"
              rows="1"
              placeholder="Replace"
              aria-label="Replace"
              spellcheck="false"
              @keydown="blockEnter"
            />
          </div>
          <button
            class="icon-btn"
            title="Replace All"
            aria-label="Replace All"
            :disabled="!totals.matches"
            @click="replaceAll"
          >
            <Icon name="replace-all" />
          </button>
        </div>
      </div>
    </div>

    <div class="details">
      <button
        class="icon-btn more"
        title="Toggle Search Details"
        aria-label="Toggle Search Details"
        :aria-expanded="search.showDetails"
        @click="search.showDetails = !search.showDetails"
      >
        <Icon name="ellipsis" :size="14" />
      </button>
      <template v-if="search.showDetails">
        <label>
          <span>files to include</span>
          <input v-model="search.include" placeholder="mis. backend/src, *.vue" spellcheck="false" />
        </label>
        <label>
          <span>files to exclude</span>
          <input v-model="search.exclude" placeholder="mis. tests, *.json" spellcheck="false" />
        </label>
      </template>
    </div>

    <div v-if="search.query && !searchError" class="summary">
      <span v-if="totals.matches">
        {{ totals.matches }} hasil di {{ totals.files }} file<template v-if="totals.capped"> (dibatasi)</template>
      </span>
      <span v-else>Tidak ada hasil.</span>
      <div style="flex: 1" />
      <button
        v-if="totals.matches"
        class="icon-btn sm"
        :title="collapsed.size ? 'Expand All' : 'Collapse All'"
        :aria-label="collapsed.size ? 'Expand All' : 'Collapse All'"
        @click="collapseAll"
      >
        <Icon :name="collapsed.size ? 'chevron-down' : 'collapse-all'" :size="14" />
      </button>
      <button class="icon-btn sm" title="Clear Search Results" aria-label="Clear Search Results" @click="clearSearch">
        <Icon name="clear-all" :size="14" />
      </button>
    </div>

    <div class="results">
      <div v-for="r in visibleResults" :key="r.path" class="file">
        <div class="file-row" :title="r.path" @click="toggleFile(r.path)">
          <Icon :name="collapsed.has(r.path) ? 'chevron-right' : 'chevron-down'" :size="12" />
          <Icon name="file" :size="14" class="ico" />
          <span class="fname">{{ fileName(r.path) }}</span>
          <span class="fdir">{{ dirName(r.path) }}</span>
          <span class="count">{{ r.matches.length }}</span>
          <span class="actions">
            <button
              v-if="search.showReplace"
              class="icon-btn xs"
              title="Replace All (file ini)"
              aria-label="Replace All in file"
              @click.stop="replaceInFile(r.path)"
            >
              <Icon name="replace-all" :size="14" />
            </button>
            <button class="icon-btn xs" title="Dismiss" aria-label="Dismiss" @click.stop="dismissed.add(r.path)">
              <Icon name="close" :size="13" />
            </button>
          </span>
        </div>
        <template v-if="!collapsed.has(r.path)">
          <div
            v-for="m in r.matches"
            :key="m.start"
            class="match"
            :class="{ current: store.openPath === r.path && store.reveal?.start === m.start }"
            :title="`${r.path}:${m.line}:${m.col}`"
            @click="revealMatch(r.path, m)"
          >
            <span class="line mono">
              <span>{{ lead(m) }}</span><span
                class="hit"
                :class="{ del: search.showReplace && search.replace !== '' }"
                >{{ m.text }}</span
              ><span v-if="search.showReplace && search.replace !== ''" class="ins">{{ replacementFor(m) }}</span
              ><span>{{ m.after }}</span>
            </span>
            <span class="actions">
              <button
                v-if="search.showReplace"
                class="icon-btn xs"
                title="Replace"
                aria-label="Replace"
                @click.stop="replaceOne(r.path, m)"
              >
                <Icon name="replace" :size="14" />
              </button>
            </span>
          </div>
        </template>
      </div>
      <p v-if="!search.query" class="hint">
        Cari teks di semua file proyek.<br />
        <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd> cari · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>H</kbd> ganti.<br />
        Di dalam satu file: <kbd>Ctrl</kbd>+<kbd>F</kbd> / <kbd>Ctrl</kbd>+<kbd>H</kbd>.
      </p>
    </div>
  </div>
</template>

<style scoped>
.search-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.form {
  display: flex;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 8px 0 2px;
}
.toggle-replace {
  width: 20px;
  height: 30px;
  flex: none;
}
.fields {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.field:focus-within {
  border-color: var(--brand);
}
.field.invalid {
  border-color: var(--fail);
}
.field textarea {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 5px 8px;
  border: 0;
  outline: none;
  resize: none;
  overflow: hidden;
  white-space: nowrap;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 12.5px;
  line-height: 18px;
}
.opts {
  display: flex;
  gap: 1px;
  padding-right: 3px;
}
.opt {
  min-width: 22px;
  height: 22px;
  padding: 0 3px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: none;
  color: var(--text-3);
  font-family: var(--mono);
  font-size: 11.5px;
  font-weight: 600;
}
.opt.word {
  text-decoration: underline;
  text-underline-offset: 2px;
}
.opt:hover {
  background: var(--surface-3);
  color: var(--text);
}
.opt.on {
  border-color: var(--brand);
  background: var(--brand-soft);
  color: var(--brand-strong);
}
.error {
  margin: 0;
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--fail-soft);
  color: var(--fail);
  font-size: 11.5px;
}
.replace-row {
  display: flex;
  align-items: center;
  gap: 2px;
}
.replace-row .icon-btn {
  flex: none;
}
.details {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 2px 8px 6px 22px;
}
.more {
  align-self: flex-end;
  width: 24px;
  height: 18px;
}
.details label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11.5px;
  color: var(--text-3);
}
.details input {
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 12.5px;
}
.summary {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 2px 8px 4px 22px;
  font-size: 12px;
  color: var(--text-3);
  border-bottom: 1px solid var(--border);
}
.icon-btn.sm {
  width: 24px;
  height: 24px;
}
.icon-btn.xs {
  width: 22px;
  height: 22px;
}
.results {
  flex: 1;
  overflow: auto;
  padding: 4px 4px 8px;
}
.file-row,
.match {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 4px 0 6px;
  border-radius: 5px;
  cursor: pointer;
  font-size: 12.5px;
  color: var(--text-2);
}
.file-row:hover,
.match:hover {
  background: var(--surface-3);
}
.match {
  padding-left: 32px;
}
.match.current {
  background: var(--brand-soft);
}
.ico {
  color: var(--text-3);
  flex: none;
}
.fname {
  color: var(--text);
  font-weight: 600;
  white-space: nowrap;
}
.fdir {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: var(--text-3);
}
.count {
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--surface-3);
  color: var(--text-2);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 17px;
  text-align: center;
}
.line {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: pre;
  font-size: 12px;
}
.hit {
  background: var(--find-hit);
  color: var(--text);
  border-radius: 2px;
}
.hit.del {
  background: var(--diff-del);
  text-decoration: line-through;
}
.ins {
  background: var(--diff-add);
  color: var(--text);
  border-radius: 2px;
}
/* Row actions appear on hover, as in VS Code; the match count hides behind them. */
.actions {
  display: none;
  gap: 1px;
}
.file-row:hover .actions,
.match:hover .actions,
.file-row:focus-within .actions,
.match:focus-within .actions {
  display: flex;
}
.file-row:hover .count {
  display: none;
}
.hint {
  padding: 10px 10px 0 18px;
  font-size: 12px;
  line-height: 1.9;
  color: var(--text-3);
}
kbd {
  padding: 0 4px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: 4px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 10.5px;
}
</style>

<script setup lang="ts">
import Icon from './Icon.vue'
import { store } from '../store'
import { changedFiles, openChanges, revertAll, revertFile } from '../changes'

const fileName = (p: string) => p.split('/').pop()
const dirName = (p: string) => p.split('/').slice(0, -1).join('/')

function revert(path: string) {
  if (confirm(`Kembalikan ${fileName(path)} ke versi starter? Ctrl+Z di editor bisa membatalkan.`)) revertFile(path)
}
</script>

<template>
  <div class="changes-view">
    <div class="summary">
      <Icon name="check-circle" :size="14" class="saved" />
      <span>Tersimpan otomatis</span>
      <div style="flex: 1" />
      <button
        class="icon-btn sm"
        title="Kembalikan semua file ke starter"
        aria-label="Kembalikan semua file ke starter"
        :disabled="!changedFiles.length"
        @click="revertAll"
      >
        <Icon name="undo" :size="14" />
      </button>
    </div>

    <div class="list">
      <p class="group-title">
        Diubah dari starter <span class="count">{{ changedFiles.length }}</span>
      </p>
      <div
        v-for="f in changedFiles"
        :key="f.path"
        class="row"
        :class="{ active: store.diffPath === f.path && store.openPath === f.path }"
        :title="`${f.path} · klik untuk melihat perubahan`"
        @click="openChanges(f.path)"
      >
        <Icon name="file" :size="14" class="ico" />
        <span class="fname">{{ fileName(f.path) }}</span>
        <span class="fdir">{{ dirName(f.path) }}</span>
        <span class="actions">
          <button
            class="icon-btn xs"
            title="Buka file"
            aria-label="Buka file"
            @click.stop="(store.diffPath = ''), (store.openPath = f.path)"
          >
            <Icon name="file" :size="13" />
          </button>
          <button
            class="icon-btn xs"
            title="Kembalikan ke starter"
            aria-label="Kembalikan ke starter"
            @click.stop="revert(f.path)"
          >
            <Icon name="undo" :size="13" />
          </button>
        </span>
        <span class="stat mono">
          <span class="add">+{{ f.added }}</span>
          <span class="del">−{{ f.removed }}</span>
        </span>
      </div>
      <p v-if="!changedFiles.length" class="hint">
        Belum ada perubahan. File yang Anda ubah akan muncul di sini, lengkap dengan perbandingan terhadap versi
        starter.
      </p>
      <p v-else class="hint small">
        Klik file untuk membandingkan <b>starter ↔ kode Anda</b>. <kbd>Ctrl</kbd>+<kbd>S</kbd> tidak wajib: setiap
        ketikan langsung tersimpan.
      </p>
    </div>
  </div>
</template>

<style scoped>
.changes-view {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-2);
}
.saved {
  color: var(--pass);
}
.icon-btn.sm {
  width: 24px;
  height: 24px;
}
.icon-btn.xs {
  width: 22px;
  height: 22px;
}
.list {
  flex: 1;
  overflow: auto;
  padding: 4px 4px 8px;
}
.group-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 4px 6px 4px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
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
  line-height: 17px;
  text-align: center;
  letter-spacing: 0;
}
.row {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 6px 0 8px;
  border-radius: 5px;
  cursor: pointer;
  font-size: 12.5px;
  color: var(--text-2);
}
.row:hover {
  background: var(--surface-3);
}
.row.active {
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
.stat {
  display: flex;
  gap: 5px;
  font-size: 11px;
  font-weight: 600;
}
.add {
  color: var(--pass);
}
.del {
  color: var(--fail);
}
.actions {
  display: none;
  gap: 1px;
}
.row:hover .actions,
.row:focus-within .actions {
  display: flex;
}
.hint {
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.7;
  color: var(--text-3);
}
.hint.small {
  font-size: 11.5px;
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

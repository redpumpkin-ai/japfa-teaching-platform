<script setup lang="ts">
import Icon from './Icon.vue'
import { store } from '../store'
import { startApi } from '../runtime/container'

function openFile() {
  const path = 'backend/' + store.api.where
  if (store.api.where && path in store.files) store.openPath = path
}
</script>

<template>
  <div v-if="store.boot.ready && store.api.state === 'crashed'" class="banner crashed" role="alert">
    <Icon name="x-circle" :size="18" />
    <div class="body">
      <strong>API berhenti karena error di kode backend Anda</strong>
      <code class="mono">{{ store.api.error }}</code>
      <span class="note">
        <template v-if="store.api.where">
          Dimulai dari
          <button class="link mono" @click="openFile">{{ store.api.where }}</button>.
        </template>
        API otomatis dijalankan lagi setelah Anda menyimpan perbaikan.
      </span>
    </div>
    <div class="actions">
      <button class="btn btn-sm" @click="store.rightTab = 'terminal'">Lihat log</button>
      <button class="btn btn-sm" @click="startApi()">Restart API</button>
    </div>
  </div>
  <div v-else-if="store.boot.ready && store.api.state === 'starting'" class="banner starting">
    <span class="spinner" />
    <span>API sedang dijalankan ulang dengan kode terbaru Anda…</span>
  </div>
</template>

<style scoped>
.banner {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
  flex: none;
}
.crashed {
  background: var(--fail-soft);
  color: var(--fail);
  border-bottom-color: var(--fail-line);
}
.starting {
  align-items: center;
  background: var(--info-soft);
  color: var(--info);
}
.body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
code {
  color: var(--fail-text);
  background: var(--surface);
  padding: 4px 6px;
  border-radius: 4px;
  font-size: 12px;
  word-break: break-word;
}
.note {
  color: var(--text-2);
}
.link {
  border: 0;
  background: none;
  padding: 0;
  color: var(--info);
  text-decoration: underline;
  font-size: 12px;
}
.actions {
  display: flex;
  gap: 6px;
}
</style>

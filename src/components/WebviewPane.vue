<script setup lang="ts">
import { ref, watch } from 'vue'
import Icon from './Icon.vue'
import { store } from '../store'
import { currentLesson } from '../course/actions'

const path = ref('/')
const src = ref('')
const frameKey = ref(0)

function go(p = path.value) {
  if (!store.previewUrl) return
  path.value = p.startsWith('/') ? p : '/' + p
  src.value = store.previewUrl + path.value
  frameKey.value++
}
watch(
  () => store.previewUrl,
  (url) => url && go(currentLesson()?.check?.type === 'verify' ? '/inventory' : '/'),
  { immediate: true },
)
</script>

<template>
  <div class="webview">
    <div class="bar">
      <button class="icon-btn" aria-label="Muat ulang" :disabled="!store.previewUrl" @click="go()">
        <Icon name="refresh" />
      </button>
      <form class="url" @submit.prevent="go()">
        <span class="host mono">localhost:5173</span>
        <input v-model="path" class="mono" aria-label="Path" spellcheck="false" />
      </form>
      <a
        class="icon-btn"
        :href="src || undefined"
        target="_blank"
        rel="noopener"
        aria-label="Buka di tab baru"
        title="Buka di tab baru (untuk DevTools / Network)"
      >
        <Icon name="external" />
      </a>
    </div>
    <iframe v-if="src" :key="frameKey" :src="src" title="StockFlow preview" allow="cross-origin-isolated" />
    <div v-else class="empty">
      <div>
        <span class="spinner" style="display: inline-block; color: var(--info)" />
        <p>Web app sedang disiapkan…</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.webview {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px;
  border-bottom: 1px solid var(--border);
}
.url {
  flex: 1;
  display: flex;
  align-items: center;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-2);
  padding: 0 12px;
  font-size: 12.5px;
  min-width: 0;
}
.host {
  color: var(--text-3);
}
.url input {
  flex: 1;
  border: 0;
  background: none;
  outline: none;
  font-size: 12.5px;
  min-width: 0;
}
iframe {
  flex: 1;
  border: 0;
  width: 100%;
  background: #fff;
}
</style>

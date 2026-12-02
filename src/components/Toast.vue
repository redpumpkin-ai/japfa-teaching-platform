<script setup lang="ts">
import Icon from './Icon.vue'
import { toast } from '../changes'
</script>

<template>
  <Transition name="toast">
    <div v-if="toast.visible" class="toast" role="status" aria-live="polite">
      <Icon name="check-circle" :size="16" class="ok" />
      <span>{{ toast.text }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 200;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 32px);
  padding: 9px 14px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-3);
  color: var(--text);
  box-shadow: var(--shadow-lg);
  font-size: 12.5px;
  font-weight: 500;
}
.ok {
  color: var(--pass);
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.18s,
    transform 0.18s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}
</style>

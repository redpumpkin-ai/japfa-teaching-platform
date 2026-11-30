<script setup lang="ts">
import { MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
/** TODO-D2-FE-02 | Event handling: turn typing and the clear button into typed
 * update:modelValue emits. Verify: typing and clearing the search updates the parent list.
 * Steps: .1 onInput() → .2 clear() */

function onInput(_event: Event) {
  // TODO-D2-FE-02.1: emit the typed value to the parent.
  // Pseudocode:
  // 1. Read event.target and narrow it to an HTMLInputElement (rename `_event` to `event`).
  // 2. Read the current input value.
  // 3. Emit update:modelValue with that value.
}
function clear() {
  // TODO-D2-FE-02.2: implement the clear action.
  // Pseudocode:
  // 1. Emit update:modelValue with an empty string.
  // 2. The parent updates modelValue, which hides the clear button.
}
</script>
<template>
  <div class="relative">
    <MagnifyingGlassIcon class="absolute left-3 top-3 h-4 text-slate-400" /><input
      class="field pl-9 pr-10"
      aria-label="Search inventory by item name or SKU"
      :value="modelValue"
      placeholder="Search item name or SKU..."
      @input="onInput"
    /><button
      v-if="modelValue"
      class="absolute right-2 top-2 rounded p-1 text-slate-500"
      aria-label="Clear search"
      @click="clear"
    >
      <XMarkIcon class="h-4" />
    </button>
  </div>
</template>

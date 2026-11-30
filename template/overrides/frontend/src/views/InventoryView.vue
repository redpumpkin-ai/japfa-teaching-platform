<script setup lang="ts">
import { reactive, ref } from 'vue'
import { PlusIcon, FunnelIcon } from '@heroicons/vue/24/outline'
import InventoryTable from '@/components/inventory/InventoryTable.vue'
import InventorySearch from '@/components/inventory/InventorySearch.vue'
import ItemForm from '@/components/inventory/ItemForm.vue'
import MovementForm from '@/components/inventory/MovementForm.vue'
import AppSelect from '@/components/ui/AppSelect.vue'
import {
  deleteItem,
  getItem,
  getItems,
  patchItem,
  postItem,
  type ItemPayload,
} from '@/services/items.api'
import { apiErrorMessage } from '@/services/api'
import { useInventoryStore } from '@/stores/inventory.store'
import type { InventoryItem, StockStatus } from '@/types/inventory.types'
import { useInventoryFilters } from '@/composables/useInventoryFilters'
import { postMovement } from '@/services/movements.api'
// Provided: the inventory list as a ref (ref itself is explained in TODO-D2-FE-03). It starts
// empty; TODO-D2-FE-00 below fills items.value from the API when the page mounts.
const items = ref<InventoryItem[]>([])

/** TODO-D2-FE-03 | ref & reactive: make the page state reactive so the UI updates.
 * Verify: typing in the search shows the × clear button (filters is reactive); after
 * TODO-D2-FE-01, clicking ↗ opens the detail drawer (selected is a ref).
 * Steps: .1 filters reactive() → .2 selected ref */
// Note: the two values below are plain (non-reactive), so the UI does not update yet.

// TODO-D2-FE-03.1: turn this plain object into reactive() state.
const filters = reactive<{ search: string; status: StockStatus | 'all' }>({
  search: '',
  status: 'all',
})
// TODO-D2-FE-03.2: replace this plain variable with ref<InventoryItem | null>(null).
let selected = ref<InventoryItem | null>(null)
// Provided UI state for the create-item and edit-item drawers.
const creating = ref(false)
const editing = ref<InventoryItem | null>(null)
const statusOptions: { value: StockStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All stock status' },
  { value: 'healthy', label: 'Healthy' },
  { value: 'low', label: 'Low stock' },
  { value: 'out', label: 'Out of stock' },
]
// Provided: filtering, counts, and paging come from useInventoryFilters (TODO-D2-FE-04/05). The
// getters always read the current filters.
const { filteredItems, lowStockCount, outOfStockCount, page } = useInventoryFilters(
  items,
  () => filters.search,
  () => filters.status,
)

/** TODO-D2-FE-00 | First API call: load the inventory list from the real backend when the page
 * mounts. Verify: after login, the Network tab shows GET /api/items with a Bearer token and
 * status 200, and the console shows no error.
 * Steps: .1 onMounted loads the items */
// Note: getItems() in '@/services/items.api' is provided and already imported.

// TODO-D2-FE-00.1: load the inventory from the API when the page mounts.
// Pseudocode:
// 1. Import onMounted from 'vue'.
// 2. Register onMounted with an async callback.
// 3. Inside it, open a try/catch.
// 4. In try: await getItems() and assign the result to items.value.
// 5. In catch: log the failure with console.error.

// Provided: refresh helper for TODO-D3-FE-09. After a successful change it reloads this page's
// list and the shared store (sidebar badge), and tracks loading and error for the template.
const store = useInventoryStore()
const loading = ref(false)
const error = ref('')
async function reload() {
  loading.value = true
  try {
    items.value = await getItems()
    await store.fetchItems()
  } catch (e) {
    error.value = apiErrorMessage(e, 'Inventory could not be loaded')
  } finally {
    loading.value = false
  }
}

/** TODO-D3-FE-09 (do this after D3-FE-08) | Full-stack integration: show the loading and error
 * states, and use every item service function from the UI.
 * Verify: create, edit, record a movement, and deactivate each send their request (Network) and
 * refresh the list; creating an item with an existing SKU shows the backend 409 message in the
 * error alert.
 * Steps: .1 onCreateItem → .2 onEditItem → .3 onUpdateItem → .4 onRecordMovement
 * → .5 onDeactivate → .6 error alert → .7 loading */

async function onCreateItem(_payload: ItemPayload) {
  // TODO-D3-FE-09.1: create the item from the drawer form.
  // Pseudocode:
  // 1. Clear error, then create the item with postItem(payload) (rename `_payload`).
  // 2. On success, close the drawer (creating) and await reload().
  // 3. Catch a failure and store apiErrorMessage(e) in error.
  error.value = ''
  try {
    await postItem(_payload)
    creating.value = false
    await reload()
  } catch (err) {
    error.value = apiErrorMessage(err)
  }
}
async function onEditItem(_item: InventoryItem) {
  // TODO-D3-FE-09.2: open the edit drawer with fresh data from the API.
  error.value = ''
  // Pseudocode:
  try {
    // 1. Clear error, then load the latest version with getItem(item.id) (rename `_item`).
    const fresh = await getItem(_item.id)
    selected.value = null
    // 2. Close the detail drawer (selected) and assign the loaded item to editing.value.
    editing.value = fresh
  } catch (err) {
    // 3. Catch a failure and store apiErrorMessage(e) in error.
    error.value = apiErrorMessage(err)
  }
}
async function onUpdateItem(_payload: ItemPayload) {
  // TODO-D3-FE-09.3: save the edited item.
  if (!editing.value) return
  error.value = ''
  // Pseudocode:
  try {
    // 1. Stop when editing.value is null; otherwise clear error.
    await patchItem(editing.value.id, _payload)
    // 2. Save the changes with patchItem(editing.value.id, payload) (rename `_payload`).
    editing.value = null
    // 3. On success, close the drawer (editing.value = null) and await reload().
    await reload()
  } catch (err) {
    // 4. Catch a failure and store apiErrorMessage(e) in error.
    error.value = apiErrorMessage(err)
  }
}
async function onRecordMovement(_payload: { type: 'IN' | 'OUT'; quantity: number; note: string }) {
  // TODO-D3-FE-09.4: record the stock movement.
  // Pseudocode:
  // 1. Stop when selected.value is null; otherwise clear error.
  if (!selected.value) return
  error.value = ''
  const id = selected.value.id
  // 2. Send postMovement() with itemId selected.value.id and the payload fields (rename
  //    `_payload` to `payload`).
  try {
    // 3. Await reload(), then point selected.value at the refreshed item from items.value so the
    //    drawer shows the new balance.
    await postMovement({ itemId: id, ..._payload })
    await reload()
    selected.value = items.value.find((i) => i.id === id) ?? null
  } catch (err) {
    // 4. Catch a failure and store apiErrorMessage(e) in error.
    error.value = apiErrorMessage(err)
  }
}
async function onDeactivate(_item: InventoryItem) {
  // TODO-D3-FE-09.5: deactivate the item.
  // Pseudocode:
  // 1. Clear error, then deactivate the item with deleteItem(item.id) (rename `_item`).
  error.value = ''
  try {
    // 2. On success, close the drawer (selected) and await reload().
    await deleteItem(_item.id)
    selected.value = null
    await reload()
  } catch (err) {
    // 3. Catch a failure and store apiErrorMessage(e) in error.
    error.value = apiErrorMessage(err)
  }
}
</script>
<template>
  <div>
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="eyebrow">Stock catalogue</p>
        <h1 class="mt-2 text-2xl font-semibold tracking-tight">Inventory</h1>
        <p class="mt-2 text-sm text-slate-500">Monitor balances, thresholds, and availability.</p>
      </div>
      <button class="btn-primary" @click="creating = true">
        <PlusIcon class="h-5" />Create item
      </button>
    </div>
    <div class="inventory-toolbar mt-7 grid gap-3 md:grid-cols-[minmax(0,1fr)_210px_auto]">
      <InventorySearch v-model="filters.search" />
      <AppSelect v-model="filters.status" :options="statusOptions" label="Stock status">
        <template #icon><FunnelIcon class="h-4 w-4" aria-hidden="true" /></template>
      </AppSelect>
      <span
        class="inline-flex items-center justify-center whitespace-nowrap rounded-md bg-slate-100 px-3 py-2 text-sm font-medium text-slate-600"
        aria-label="Stock alert counts"
        >{{ lowStockCount }} low · {{ outOfStockCount }} out</span
      >
    </div>
    <!-- TODO-D3-FE-09.6: replace false with error and interpolate the error message instead of
    the sample text. -->
    <div
      v-if="error"
      class="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      role="alert"
    >
      {{ error }}
    </div>
    <!-- TODO-D3-FE-09.7: replace false with the loading state. -->
    <div
      v-if="loading"
      class="card mt-4 p-12 text-center text-sm text-slate-500"
      role="status"
      aria-live="polite"
    >
      Loading inventory…
    </div>
    <template v-else>
      <p class="my-4 text-sm text-slate-500">
        Showing <strong class="text-slate-800">{{ filteredItems.length }}</strong> of
        {{ items.length }} items
      </p>
      <!-- Note: InventoryTable (TODO-D2-FE-01) already renders the empty state. The table gets
      only the current page (5 rows per page). -->
      <InventoryTable
        :items="filteredItems.slice((page - 1) * 5, page * 5)"
        @select="selected = $event"
      />
      <div class="mt-4 flex items-center justify-between gap-3 text-sm text-slate-500">
        <span>Page {{ page }} of {{ Math.max(1, Math.ceil(filteredItems.length / 5)) }}</span>
        <div class="flex gap-2">
          <button
            class="btn-secondary min-h-9 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="page <= 1"
            @click="page--"
          >
            Prev
          </button>
          <button
            class="btn-secondary min-h-9 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="page >= Math.ceil(filteredItems.length / 5)"
            @click="page++"
          >
            Next
          </button>
        </div>
      </div>
    </template>
    <div
      v-if="selected"
      class="fixed inset-0 z-50 flex justify-end bg-slate-950/30"
      @click.self="selected = null"
    >
      <aside
        class="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-7 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Inventory item details"
      >
        <button class="text-sm text-slate-500" @click="selected = null">← Back to inventory</button>
        <p class="eyebrow mt-10">{{ selected.sku }}</p>
        <h2 class="mt-3 text-2xl font-bold">{{ selected.name }}</h2>
        <p class="mt-2 text-sm text-slate-500">
          {{ selected.category }} · stocked by {{ selected.unit }}
        </p>
        <div class="mt-8 grid grid-cols-2 gap-3">
          <div class="rounded-lg bg-slate-50 p-4">
            <p class="text-xs text-slate-500">Available</p>
            <p class="mt-2 text-3xl font-bold">{{ selected.currentStock }}</p>
          </div>
          <div class="rounded-lg bg-slate-50 p-4">
            <p class="text-xs text-slate-500">Minimum</p>
            <p class="mt-2 text-3xl font-bold">{{ selected.minimumStock }}</p>
          </div>
        </div>
        <div class="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Dynamic detail routing and live stock movement are unlocked in Day 3 missions.
        </div>
        <h3 class="mt-8 text-sm font-semibold">Record stock movement</h3>
        <div class="mt-4">
          <MovementForm :available="selected.currentStock" @submit="onRecordMovement" />
        </div>
        <div class="mt-8 grid grid-cols-2 gap-3 border-t border-slate-100 pt-5">
          <button class="btn-secondary w-full" @click="onEditItem(selected)">Edit item</button>
          <button class="btn-secondary w-full" @click="onDeactivate(selected)">
            Deactivate item
          </button>
        </div>
      </aside>
    </div>
    <div
      v-if="creating"
      class="fixed inset-0 z-50 flex justify-end bg-slate-950/30"
      @click.self="creating = false"
    >
      <aside
        class="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-7 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Create inventory item"
      >
        <button class="text-sm text-slate-500" @click="creating = false">
          ← Back to inventory
        </button>
        <h2 class="mt-10 text-2xl font-bold">Create item</h2>
        <p class="mt-2 text-sm text-slate-500">Add a new SKU to the stock catalogue.</p>
        <div class="mt-8">
          <ItemForm @submit="onCreateItem" @cancel="creating = false" />
        </div>
      </aside>
    </div>
    <div
      v-if="editing"
      class="fixed inset-0 z-50 flex justify-end bg-slate-950/30"
      @click.self="editing = null"
    >
      <aside
        class="h-full w-full max-w-md overflow-y-auto border-l border-slate-200 bg-white p-7 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Edit inventory item"
      >
        <button class="text-sm text-slate-500" @click="editing = null">← Back to inventory</button>
        <p class="eyebrow mt-10">{{ editing.sku }}</p>
        <h2 class="mt-3 text-2xl font-bold">Edit item</h2>
        <p class="mt-2 text-sm text-slate-500">Update the details of {{ editing.name }}.</p>
        <div class="mt-8">
          <ItemForm
            :key="editing.id"
            :initial="editing"
            @submit="onUpdateItem"
            @cancel="editing = null"
          />
        </div>
      </aside>
    </div>
  </div>
</template>

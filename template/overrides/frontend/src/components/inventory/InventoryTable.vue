<script setup lang="ts">
import { ArrowUpRightIcon } from '@heroicons/vue/24/outline'
import StatusBadge from '@/components/ui/StatusBadge.vue'
import type { InventoryItem } from '@/types/inventory.types'
import { formatDate } from '@/utils/formatDate'
defineProps<{ items: InventoryItem[] }>()
// Provided: the typed `select` event; InventoryView opens the detail drawer when it fires.
defineEmits<{ select: [Item: InventoryItem] }>()
</script>
<!-- TODO-D2-FE-01 | Template rendering: render the typed `items` collection and the empty state
with v-if/v-for/interpolation/bindings/v-on. Verify: Inventory lists every API item with a
status badge (neutral "Status" until TODO-D2-FE-06); [] shows only the empty state; clicking ↗
opens the detail drawer once TODO-D2-FE-03 is done.
Steps: .1 v-if wrapper → .2 v-for row → .3–.8 interpolations and bindings → .9 v-else empty state -->
<!-- Note: the markup and classes are complete; replace the static sample row with data from
`items` using Vue only. -->
<template>
  <div class="card overflow-hidden">
    <!-- TODO-D2-FE-01.1: render this wrapper only when items is not empty (v-if). -->
    <div class="overflow-x-auto">
      <table class="w-full min-w-[760px] inventory-table text-left">
        <thead class="border-b border-slate-200 text-xs font-medium text-slate-500">
          <tr>
            <th class="px-6 py-4">Item</th>
            <th class="px-4 py-4">Category</th>
            <th class="px-4 py-4 text-right">Available</th>
            <th class="px-4 py-4">Status</th>
            <th class="px-4 py-4">Updated</th>
            <th class="px-6 py-4"><span class="sr-only">View item</span></th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100">
          <!-- TODO-D2-FE-01.2: add v-for="item in items" and :key="item.id" to this <tr>. -->
          <tr class="group hover:bg-brand-50/40">
            <td class="px-6 py-4">
              <!-- TODO-D2-FE-01.3: interpolate item.name and item.sku. -->
              <p class="text-sm font-semibold">Packaging Bag 25 kg</p>
              <p class="mt-1 text-xs text-slate-500">PKG-025</p>
            </td>
            <!-- TODO-D2-FE-01.4: interpolate item.category. -->
            <td class="px-4 py-4 text-sm text-slate-600">Packaging</td>
            <td class="px-4 py-4 text-right">
              <!-- TODO-D2-FE-01.5: interpolate item.currentStock.toLocaleString(), item.unit,
              and item.minimumStock. -->
              <span class="text-base font-semibold tabular-nums">1,220</span
              ><span class="ml-1 text-xs text-slate-500">bag</span>
              <p class="text-xs text-slate-400">min. 250</p>
            </td>
            <td class="px-4 py-4">
              <!-- TODO-D2-FE-01.6: bind :status to item.status instead of the static sample. -->
              <StatusBadge status="healthy" />
            </td>
            <!-- TODO-D2-FE-01.7: interpolate formatDate(item.updatedAt). -->
            <td class="px-4 py-4 text-sm text-slate-500">09 Nov, 10:20</td>
            <td class="px-6 py-4 text-right">
              <!-- TODO-D2-FE-01.8: bind :aria-label to `View ${item.name}`, and add @click that
              emits select with the complete item ($emit). -->
              <button
                class="rounded-md p-2 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                aria-label="View Packaging Bag 25 kg"
              >
                <ArrowUpRightIcon class="h-5" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <!-- TODO-D2-FE-01.9: show this empty state only when items is empty (v-else). -->
    <div class="p-12 text-center text-sm text-slate-500">
      No inventory matches your filters.
    </div>
  </div>
</template>

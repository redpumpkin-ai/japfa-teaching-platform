<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Icon from './Icon.vue'
import SearchPanel from './SearchPanel.vue'
import ChangesPanel from './ChangesPanel.vue'
import { changedFiles } from '../changes'
import { openSearch } from '../search'
import { store } from '../store'
import { workspacePaths } from '../runtime/workspace'
import { isModified } from '../runtime/container'
import { currentLesson } from '../course/actions'

type Node = { name: string; path: string; dir: boolean; children: Node[] }

const root = computed(() => {
  const top: Node = { name: '', path: '', dir: true, children: [] }
  for (const path of workspacePaths) {
    const parts = path.split('/')
    let node = top
    parts.forEach((part, i) => {
      const sub = parts.slice(0, i + 1).join('/')
      let child = node.children.find((c) => c.name === part)
      if (!child) {
        child = { name: part, path: sub, dir: i < parts.length - 1, children: [] }
        node.children.push(child)
      }
      node = child
    })
  }
  const sort = (n: Node) => {
    n.children.sort((a, b) => (a.dir === b.dir ? a.name.localeCompare(b.name) : a.dir ? -1 : 1))
    n.children.forEach(sort)
  }
  sort(top)
  return top
})

const open = reactive(new Set<string>(['backend', 'frontend']))
const filter = ref('')
watch(
  () => store.openPath,
  (p) => {
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i++) open.add(parts.slice(0, i).join('/'))
  },
  { immediate: true },
)

const lessonFiles = computed(() => new Set(currentLesson()?.files ?? []))
const matches = computed(() =>
  filter.value.trim()
    ? workspacePaths.filter((p) => p.toLowerCase().includes(filter.value.trim().toLowerCase()))
    : [],
)

const rows = computed(() => {
  const out: { node: Node; depth: number }[] = []
  const walk = (n: Node, depth: number) => {
    for (const c of n.children) {
      out.push({ node: c, depth })
      if (c.dir && open.has(c.path)) walk(c, depth + 1)
    }
  }
  walk(root.value, 0)
  return out
})

// Like VS Code's "Collapse Folders in Explorer".
function collapseAll() {
  open.clear()
}

function toggle(n: Node) {
  if (n.dir) open.has(n.path) ? open.delete(n.path) : open.add(n.path)
  else store.openPath = n.path
}
</script>

<template>
  <!-- Minimized: thin rail; the open file stays visible in the editor tabs. -->
  <section v-if="!store.showTree" class="pane tree-rail">
    <button
      class="icon-btn"
      title="Tampilkan panel file"
      aria-label="Tampilkan panel file"
      @click="store.showTree = true"
    >
      <Icon name="panel-open" :size="18" />
    </button>
    <button class="icon-btn" title="Search (Ctrl+Shift+F)" aria-label="Search" @click="openSearch()">
      <Icon name="search" :size="16" />
    </button>
    <button class="rail-label" title="Tampilkan panel file" @click="store.showTree = true">
      <Icon name="folder" :size="15" /> Files
    </button>
  </section>

  <section v-else class="pane tree">
    <div class="pane-head">
      <div class="views" role="tablist">
        <button
          class="view"
          role="tab"
          :aria-selected="store.sideView === 'files'"
          :class="{ active: store.sideView === 'files' }"
          title="Explorer"
          aria-label="Files"
          @click="store.sideView = 'files'"
        >
          <Icon name="folder" :size="14" /> <span class="view-label">Files</span>
        </button>
        <button
          class="view"
          role="tab"
          :aria-selected="store.sideView === 'search'"
          :class="{ active: store.sideView === 'search' }"
          title="Search (Ctrl+Shift+F)"
          aria-label="Search"
          @click="store.sideView = 'search'"
        >
          <Icon name="search" :size="14" /> <span class="view-label">Search</span>
        </button>
        <button
          class="view"
          role="tab"
          :aria-selected="store.sideView === 'changes'"
          :class="{ active: store.sideView === 'changes' }"
          :title="`Changes: ${changedFiles.length} file diubah dari starter`"
          :aria-label="`Changes (${changedFiles.length})`"
          @click="store.sideView = 'changes'"
        >
          <Icon name="diff" :size="14" /> <span class="view-label">Changes</span>
          <span v-if="changedFiles.length" class="badge">{{ changedFiles.length }}</span>
        </button>
      </div>
      <div style="flex: 1" />
      <div v-if="store.sideView === 'files'" class="hover-actions">
        <button
          class="icon-btn"
          title="Collapse Folders in Explorer"
          aria-label="Collapse Folders in Explorer"
          @click="collapseAll"
        >
          <Icon name="collapse-all" />
        </button>
      </div>
      <button
        class="icon-btn"
        title="Sembunyikan panel file"
        aria-label="Sembunyikan panel file"
        @click="store.showTree = false"
      >
        <Icon name="panel-close" :size="18" />
      </button>
    </div>
    <SearchPanel v-if="store.sideView === 'search'" />
    <ChangesPanel v-if="store.sideView === 'changes'" />
    <div v-if="store.sideView === 'files'" class="search">
      <input v-model="filter" placeholder="Cari file…" aria-label="Cari file" />
    </div>
    <div v-if="store.sideView === 'files'" class="list">
      <template v-if="filter.trim()">
        <button
          v-for="p in matches"
          :key="p"
          class="row"
          :class="{ active: store.openPath === p }"
          @click="store.openPath = p"
        >
          <Icon name="file" :size="14" /> <span class="name">{{ p }}</span>
        </button>
        <p v-if="!matches.length" class="none">Tidak ada file cocok.</p>
      </template>
      <template v-else>
        <button
          v-for="{ node, depth } in rows"
          :key="node.path"
          class="row"
          :class="{ active: store.openPath === node.path, lesson: lessonFiles.has(node.path) }"
          :style="{ paddingLeft: 8 + depth * 12 + 'px' }"
          :title="node.path"
          @click="toggle(node)"
        >
          <Icon v-if="node.dir" :name="open.has(node.path) ? 'chevron-down' : 'chevron-right'" :size="12" />
          <Icon :name="node.dir ? (open.has(node.path) ? 'folder-open' : 'folder') : 'file'" :size="14" class="ico" />
          <span class="name">{{ node.name }}</span>
          <span v-if="lessonFiles.has(node.path)" class="todo">TODO</span>
          <span
            v-else-if="!node.dir && isModified(node.path)"
            class="mod"
            title="Diubah dari versi starter · tersimpan otomatis"
          />
        </button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.tree {
  height: 100%;
}
.tree {
  container: sidepanel / inline-size;
}
.tree .pane-head {
  height: 38px;
  gap: 2px;
  padding-left: 6px;
}
.views {
  display: flex;
  gap: 2px;
}
.view {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border: 0;
  border-radius: 5px;
  background: none;
  color: var(--text-3);
  font-size: 12.5px;
  font-weight: 600;
}
.view:hover {
  color: var(--text);
}
.view.active {
  background: var(--surface-3);
  color: var(--text);
}
.badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--info);
  color: var(--on-brand);
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
}
@container sidepanel (max-width: 330px) {
  .view-label {
    display: none;
  }
}
/* Explorer actions appear on hover (or keyboard focus), as in VS Code. */
.hover-actions {
  display: flex;
  opacity: 0;
  transition: opacity 0.12s;
}
.tree:hover .hover-actions,
.tree:focus-within .hover-actions {
  opacity: 1;
}
.tree-rail {
  height: 100%;
  align-items: center;
  padding: 6px 0;
  gap: 8px;
}
.rail-label {
  writing-mode: vertical-rl;
  display: flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: none;
  padding: 4px 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}
.rail-label:hover {
  color: var(--brand-strong);
}
.search {
  padding: 8px;
  border-bottom: 1px solid var(--border);
}
.search input {
  width: 100%;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 12.5px;
}
.list {
  flex: 1;
  overflow: auto;
  padding: 6px 4px;
}
.row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding-right: 6px;
  border: 0;
  border-radius: 5px;
  background: none;
  font-size: 12.5px;
  color: var(--text-2);
  text-align: left;
}
.row:hover {
  background: var(--surface-3);
}
.row.active {
  background: var(--brand-soft);
  color: var(--brand-strong);
  font-weight: 600;
}
.row.lesson:not(.active) {
  color: var(--text);
  font-weight: 600;
}
.ico {
  color: var(--text-3);
}
.name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.todo {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.04em;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--warn-soft);
  color: var(--warn);
}
.mod {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--info);
}
.none {
  padding: 8px;
  color: var(--text-3);
  font-size: 12px;
}
</style>

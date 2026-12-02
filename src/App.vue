<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TopBar from './components/TopBar.vue'
import LessonPanel from './components/LessonPanel.vue'
import FileTree from './components/FileTree.vue'
import CodeEditor from './components/CodeEditor.vue'
import RightPanel from './components/RightPanel.vue'
import SolutionModal from './components/SolutionModal.vue'
import Toast from './components/Toast.vue'
import { store } from './store'

// Panel layout is a per-viewer convenience, remembered in localStorage when available.
const LAYOUT_KEY = 'stockflow-lab-layout'
const DEFAULT_LEFT = 320
const RAIL = 48
const EDITOR_MIN = 360
const DEFAULT_TREE = 220
let saved: { left?: number; right?: number; tree?: number; collapsed?: boolean; treeOpen?: boolean } = {}
try {
  saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}')
} catch {
  saved = {}
}
const leftWidth = ref(saved.left ?? DEFAULT_LEFT)
const rightWidth = ref(saved.right ?? Math.round(Math.min(window.innerWidth * 0.38, 720)))
const treeWidth = ref(saved.tree ?? DEFAULT_TREE)
store.lessonCollapsed = saved.collapsed ?? false
if (saved.treeOpen !== undefined) store.showTree = saved.treeOpen

watch([leftWidth, rightWidth, treeWidth, () => store.lessonCollapsed, () => store.showTree], () => {
  try {
    localStorage.setItem(
      LAYOUT_KEY,
      JSON.stringify({
        left: leftWidth.value,
        right: rightWidth.value,
        tree: treeWidth.value,
        collapsed: store.lessonCollapsed,
        treeOpen: store.showTree,
      }),
    )
  } catch {
    /* storage unavailable */
  }
})

// Draggable splitters: after the lesson panel, after the file tree, and before the right panel.
let dragging: 'left' | 'tree' | 'right' | null = null
const leftNow = () => (store.lessonCollapsed ? RAIL : leftWidth.value)
const treeNow = () => (store.showTree ? treeWidth.value : RAIL)
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))

const onMove = (e: PointerEvent) => {
  if (dragging === 'left') {
    const x = e.clientX - 8
    // Dragging far enough to the left minimizes the panel, like an editor sidebar.
    if (x < 180) {
      store.lessonCollapsed = true
      return
    }
    store.lessonCollapsed = false
    const max = window.innerWidth - rightWidth.value - treeNow() - EDITOR_MIN - 40
    leftWidth.value = Math.round(clamp(x, 260, Math.min(max, 720)))
  } else if (dragging === 'tree') {
    const w = e.clientX - (8 + leftNow() + 8)
    if (w < 120) {
      store.showTree = false
      return
    }
    store.showTree = true
    const max = window.innerWidth - leftNow() - rightWidth.value - EDITOR_MIN - 40
    treeWidth.value = Math.round(clamp(w, 160, Math.min(max, 520)))
  } else if (dragging === 'right') {
    const max = window.innerWidth - leftNow() - treeNow() - EDITOR_MIN - 40
    rightWidth.value = Math.round(clamp(window.innerWidth - e.clientX - 8, 360, max))
  }
}
const stop = () => {
  dragging = null
  document.body.classList.remove('resizing')
}
function start(which: 'left' | 'tree' | 'right') {
  dragging = which
  document.body.classList.add('resizing')
}
function resetLeft() {
  store.lessonCollapsed = false
  leftWidth.value = DEFAULT_LEFT
}
function resetTree() {
  store.showTree = true
  treeWidth.value = DEFAULT_TREE
}
onMounted(() => {
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', stop)
})
onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', stop)
})
</script>

<template>
  <div class="app">
    <TopBar />
    <main
      class="workspace"
      :style="{
        gridTemplateColumns: `${store.lessonCollapsed ? RAIL : leftWidth}px 8px ${store.showTree ? treeWidth : RAIL}px 8px minmax(${EDITOR_MIN}px, 1fr) 8px ${rightWidth}px`,
      }"
    >
      <LessonPanel />
      <div
        class="splitter"
        role="separator"
        aria-orientation="vertical"
        aria-label="Ubah lebar panel soal (klik dua kali untuk ukuran awal)"
        title="Geser untuk mengubah lebar · klik dua kali untuk ukuran awal"
        @pointerdown.prevent="start('left')"
        @dblclick="resetLeft"
      />
      <FileTree />
      <div
        class="splitter"
        role="separator"
        aria-orientation="vertical"
        aria-label="Ubah lebar panel file (klik dua kali untuk ukuran awal)"
        title="Geser untuk mengubah lebar · klik dua kali untuk ukuran awal"
        @pointerdown.prevent="start('tree')"
        @dblclick="resetTree"
      />
      <CodeEditor />
      <div
        class="splitter"
        role="separator"
        aria-orientation="vertical"
        aria-label="Ubah lebar panel kanan"
        @pointerdown.prevent="start('right')"
      />
      <RightPanel />
    </main>
    <SolutionModal v-if="store.solutionFor" />
    <Toast />
  </div>
</template>

<style>
.app {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.workspace {
  flex: 1;
  min-height: 0;
  display: grid;
  column-gap: 0;
  padding: 8px;
}
.workspace > .splitter {
  cursor: col-resize;
  position: relative;
}
.workspace > .splitter::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 4px;
  height: 36px;
  margin: -18px 0 0 -2px;
  border-radius: 4px;
  background: var(--border-strong);
  transition: background 0.15s;
}
.workspace > .splitter:hover::after,
body.resizing .workspace > .splitter::after {
  background: var(--brand);
}
body.resizing {
  cursor: col-resize;
  user-select: none;
}
body.resizing iframe {
  pointer-events: none;
}
</style>

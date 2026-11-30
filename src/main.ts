import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'
import './editor/monaco'
import { store } from './store'
import { storage } from './runtime/storage'
import { boot } from './runtime/container'
import { workspace } from './runtime/workspace'
import { openLesson } from './course/actions'
import { lessonById, playableLessons } from './course/lessons'
import { loadCachedTypes, loadProjectModels } from './editor/intellisense'

// Monaco cancels in-flight language requests when the model changes; that is not an error.
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason?.name === 'Canceled' || e.reason?.message === 'Canceled') e.preventDefault()
})

async function start() {
  const [progress, ui, savedFiles] = await Promise.all([
    storage.loadProgress(),
    storage.loadUi(),
    storage.loadFiles(),
  ])
  store.progress = progress
  // Files are editable immediately, while the runtime is still booting.
  store.files = { ...workspace.files, ...savedFiles }
  const saved = lessonById(ui.lessonId ?? '')
  openLesson(saved && !saved.upcoming ? saved.id : playableLessons[0]!.id)
  createApp(App).mount('#app')
  loadCachedTypes()
  loadProjectModels(store.files)
  boot()
}
start()

// Anonymous persistence in the participant's own browser (IndexedDB).
import { createStore, get, set, del } from 'idb-keyval'

const db = createStore('japfa-course', 'state')

export type LessonProgress = {
  status: 'started' | 'done'
  steps?: boolean[]
  verify?: boolean[]
  lastRun?: { passed: number; total: number; at: number }
}

export const storage = {
  // Only files that differ from the starter are stored.
  loadFiles: () => get<Record<string, string>>('files', db).then((v) => v ?? {}),
  saveFiles: (files: Record<string, string>) => set('files', files, db),
  loadDatabase: () => get<Uint8Array>('sqlite', db),
  saveDatabase: (bytes: Uint8Array) => set('sqlite', bytes, db),
  loadProgress: () => get<Record<string, LessonProgress>>('progress', db).then((v) => v ?? {}),
  saveProgress: (p: Record<string, LessonProgress>) => set('progress', p, db),
  loadUi: () => get<{ lessonId?: string }>('ui', db).then((v) => v ?? {}),
  saveUi: (ui: { lessonId?: string }) => set('ui', ui, db),
  async clearAll() {
    await Promise.all(['files', 'sqlite', 'progress', 'ui'].map((k) => del(k, db)))
  },
}

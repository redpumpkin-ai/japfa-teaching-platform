import { reactive } from 'vue'
import type { LessonProgress } from './runtime/storage'

export type BootStepKey = 'runtime' | 'install' | 'database' | 'api' | 'web'
export type StepStatus = 'pending' | 'running' | 'done' | 'error'
export type RightTab = 'preview' | 'api' | 'tests' | 'terminal'

export type TestCase = {
  title: string
  status: 'passed' | 'failed' | 'skipped' | 'pending'
  duration: number
  failure?: string
}
export type TestGroup = { title: string; cases: TestCase[] }
export type TestRun = {
  lessonId: string
  running: boolean
  startedAt: number
  durationMs?: number
  groups: TestGroup[]
  loadError?: string
  passed: number
  total: number
}

export const store = reactive({
  boot: {
    steps: [
      { key: 'runtime', label: 'Menyalakan runtime Node.js di browser', status: 'pending' },
      { key: 'install', label: 'Memasang dependency (npm install)', status: 'pending' },
      { key: 'database', label: 'Menyiapkan database SQLite Anda', status: 'pending' },
      { key: 'api', label: 'Menjalankan API (Express :3000)', status: 'pending' },
      { key: 'web', label: 'Menjalankan web app (Vite :5173)', status: 'pending' },
    ] as { key: BootStepKey; label: string; status: StepStatus; ms?: number }[],
    error: '',
    ready: false,
  },
  previewUrl: '',
  apiUp: false,
  // Supervised participant API: 'crashed' means their backend code threw while starting.
  api: { state: 'starting' as 'starting' | 'running' | 'crashed', error: '', where: '' },
  lessonId: '',
  openPath: '',
  // Current content of every workspace file (starter + participant edits).
  files: {} as Record<string, string>,
  progress: {} as Record<string, LessonProgress>,
  rightTab: 'preview' as RightTab,
  testRun: null as TestRun | null,
  solutionFor: '' as string,
  apiToken: '',
  // The file tree starts collapsed on narrower screens to leave room for the editor.
  showTree: window.innerWidth >= 1680,
  // Lesson (soal) panel minimized to a thin rail.
  lessonCollapsed: false,
  // Side panel view: file explorer or workspace search (VS Code's Explorer / Search).
  sideView: 'files' as 'files' | 'search' | 'changes',
  // When equal to openPath, the editor shows that file as a diff against its starter version.
  diffPath: '',
  // Ask the editor to select a range in a file (search results).
  reveal: null as { path: string; start: number; end: number; nonce: number } | null,
})

export function setStep(key: BootStepKey, status: StepStatus, startedAt?: number) {
  const step = store.boot.steps.find((s) => s.key === key)!
  step.status = status
  if (startedAt && status === 'done') step.ms = performance.now() - startedAt
}

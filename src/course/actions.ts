import { store } from '../store'
import { lessonById, playableLessons, type Lesson } from './lessons'
import { storage, type LessonProgress } from '../runtime/storage'
import { runLessonTests, updateFile } from '../runtime/container'
import { starterOf } from '../runtime/workspace'
import { solutionOf } from '../runtime/solutions'

export const currentLesson = () => lessonById(store.lessonId)

export function progressOf(id: string): LessonProgress {
  return (store.progress[id] ??= { status: 'started' })
}
export const isDone = (id: string) => store.progress[id]?.status === 'done'

export function saveProgress() {
  storage.saveProgress(JSON.parse(JSON.stringify(store.progress)))
}

export function openLesson(id: string) {
  const lesson = lessonById(id)
  if (!lesson || lesson.upcoming) return
  store.lessonId = id
  store.openPath = lesson.files[0] ?? store.openPath
  if (lesson.panel) store.rightTab = lesson.panel === 'tests' ? 'tests' : lesson.panel
  if (!store.progress[id]) {
    progressOf(id)
    saveProgress()
  }
  storage.saveUi({ lessonId: id })
}

export function neighbour(lesson: Lesson, dir: 1 | -1) {
  const i = playableLessons.findIndex((l) => l.id === lesson.id)
  return playableLessons[i + dir]
}

export async function runTestsFor(lesson: Lesson) {
  if (lesson.check?.type !== 'test') return
  store.rightTab = 'tests'
  const result = await runLessonTests(lesson.id, lesson.check.workspace, lesson.check.pattern)
  const p = progressOf(lesson.id)
  p.lastRun = { passed: result.passed, total: result.total, at: Date.now() }
  if (result.total > 0 && result.passed === result.total) p.status = 'done'
  saveProgress()
}

export function markDone(lesson: Lesson, done = true) {
  progressOf(lesson.id).status = done ? 'done' : 'started'
  saveProgress()
}

export function toggleItem(lesson: Lesson, list: 'steps' | 'verify', index: number) {
  const p = progressOf(lesson.id)
  const arr = (p[list] ??= [])
  arr[index] = !arr[index]
  saveProgress()
}

export function applySolution(path: string) {
  const solution = solutionOf(path)
  if (solution !== undefined) updateFile(path, solution)
}
export function resetToStarter(path: string) {
  updateFile(path, starterOf(path))
}

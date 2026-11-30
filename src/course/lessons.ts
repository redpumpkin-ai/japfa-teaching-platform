import { lessons as rawLessons } from './lessons.data.mjs'

export type LessonCheck =
  | { type: 'test'; workspace: 'backend' | 'frontend'; pattern: string }
  | { type: 'verify'; path: string }

export type Lesson = {
  id: string
  day: number
  track: 'backend' | 'frontend'
  concept: string
  title: string
  files: string[]
  upcoming?: boolean
  check?: LessonCheck
  panel?: 'tests' | 'api' | 'preview'
  brief?: string
  steps?: string[]
  verify?: string[]
  hint?: string
}

export const lessons = rawLessons as Lesson[]
export const playableLessons = lessons.filter((l) => !l.upcoming)
export const lessonById = (id: string) => lessons.find((l) => l.id === id)

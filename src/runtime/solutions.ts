// Lesson solutions are shipped encrypted (scripts/build-template.mjs, AES-GCM with a key derived
// from the trainer's password). They only become readable in a browser where the trainer's
// password has been entered; that browser then stays unlocked.
import { reactive } from 'vue'
import { workspace } from './workspace'

const KEY = 'stockflow-lab-solution-pass'

export const solutionLock = reactive({
  unlocked: false,
  solutions: {} as Record<string, string>,
})

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

async function decrypt(password: string): Promise<Record<string, string>> {
  const { salt, iv, iterations, data } = workspace.solutionsLocked
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: fromB64(salt), iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  )
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(data))
  return JSON.parse(new TextDecoder().decode(plain))
}

/** True when the password is right (a wrong one fails AES-GCM's authentication check). */
export async function unlockSolutions(password: string): Promise<boolean> {
  try {
    solutionLock.solutions = await decrypt(password)
    solutionLock.unlocked = true
    try {
      localStorage.setItem(KEY, password)
    } catch {
      /* storage unavailable: unlocked for this visit only */
    }
    return true
  } catch {
    return false
  }
}

export function lockSolutions() {
  solutionLock.unlocked = false
  solutionLock.solutions = {}
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}

export const solutionOf = (path: string): string | undefined => solutionLock.solutions[path]

// A browser the trainer already unlocked stays unlocked.
try {
  const saved = localStorage.getItem(KEY)
  if (saved) unlockSolutions(saved).then((ok) => ok || lockSolutions())
} catch {
  /* storage unavailable */
}

// Light / dark theme. Follows the system setting until the viewer picks one with the toggle;
// the choice is a per-viewer convenience kept in localStorage.
import { computed, ref, watch } from 'vue'

type Choice = 'light' | 'dark' | null
const KEY = 'stockflow-lab-theme'

let saved: Choice = null
try {
  const v = localStorage.getItem(KEY)
  saved = v === 'light' || v === 'dark' ? v : null
} catch {
  saved = null
}

const media = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(media.matches)
media.addEventListener('change', (e) => (systemDark.value = e.matches))

export const themeChoice = ref<Choice>(saved)
export const isDark = computed(() => (themeChoice.value ? themeChoice.value === 'dark' : systemDark.value))

export function toggleTheme() {
  themeChoice.value = isDark.value ? 'light' : 'dark'
  try {
    localStorage.setItem(KEY, themeChoice.value)
  } catch {
    /* storage unavailable */
  }
}

watch(
  themeChoice,
  (choice) => {
    if (choice) document.documentElement.dataset.theme = choice
    else delete document.documentElement.dataset.theme
  },
  { immediate: true },
)

/** Current value of a CSS custom property (theme tokens live in styles.css). */
export const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()

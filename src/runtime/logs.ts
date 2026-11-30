// Output streams of the processes running in the container. Terminals subscribe and replay.
export type LogChannel = 'setup' | 'api' | 'web' | 'tests'

const MAX = 200_000
const buffers: Record<LogChannel, string> = { setup: '', api: '', web: '', tests: '' }
const listeners = new Set<(channel: LogChannel, chunk: string) => void>()

export function writeLog(channel: LogChannel, chunk: string) {
  buffers[channel] = (buffers[channel] + chunk).slice(-MAX)
  listeners.forEach((l) => l(channel, chunk))
}
export const readLog = (channel: LogChannel) => buffers[channel]
export function clearLog(channel: LogChannel) {
  buffers[channel] = ''
}
export function onLog(listener: (channel: LogChannel, chunk: string) => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '')

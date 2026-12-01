import { addLog, logLevels } from './records'

export function installConsole (): void {
  for (const level of logLevels) {
    const original = console[level]
    if (typeof original !== 'function') continue
    try {
      console[level] = (...values: unknown[]) => {
        original.apply(console, values)
        addLog(level, values)
      }
    } catch {
      // 某些运行时的 console 方法为只读。
    }
  }
}

import { formatUrl, formatValue } from './format'

export const logLevels = ['log', 'info', 'warn', 'error'] as const
export type LogLevel = typeof logLevels[number]

interface LogRecord {
  id: number
  at: number
  level: LogLevel
  text: string
}

export interface NetworkRecord {
  id: number
  at: number
  method: string
  url: string
  requestHeaders: string
  requestBody: string
  status?: number
  elapsed?: number
  responseHeaders?: string
  responseBody?: string
  error?: string
}

interface Records {
  logs: readonly LogRecord[]
  requests: readonly NetworkRecord[]
}

let records: Records = { logs: [], requests: [] }
let sequence = 0
let notifyTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function update (snapshot: Records): void {
  records = snapshot
  if (notifyTimer !== undefined || !listeners.size) return
  notifyTimer = setTimeout(() => {
    notifyTimer = undefined
    for (const notify of listeners) notify()
  }, 100)
}

export function subscribe (notify: () => void): () => void {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function getRecords (): Records {
  return records
}

export function clearRecords (kind: keyof Records): void {
  update({ ...records, [kind]: [] })
}

export function addLog (level: LogLevel, values: readonly unknown[]): void {
  const text = values.slice(0, 6).map(value => formatValue(value, '', true)).join(' ').slice(0, 3200)
  update({ ...records, logs: [{ id: ++sequence, at: Date.now(), level, text }, ...records.logs.slice(0, 99)] })
}

export function beginRequest (method: string, url: string, headers?: unknown, body?: unknown): number {
  const entry: NetworkRecord = {
    id: ++sequence,
    at: Date.now(),
    method: method.toUpperCase(),
    url: formatUrl(url),
    requestHeaders: formatValue(headers, '', true),
    requestBody: formatValue(body, '', true),
  }
  update({ ...records, requests: [entry, ...records.requests.slice(0, 59)] })
  return entry.id
}

export function finishRequest (id: number, status?: number, headers?: unknown, body?: unknown, error?: unknown): void {
  if (!records.requests.some(entry => entry.id === id)) return
  update({
    ...records,
    requests: records.requests.map(entry => entry.id === id ? {
      ...entry,
      status,
      elapsed: entry.elapsed ?? Math.max(0, Date.now() - entry.at),
      responseHeaders: formatValue(headers),
      responseBody: formatValue(body),
      error: formatValue(error),
    } : entry),
  })
}

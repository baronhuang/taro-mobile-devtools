import { addLog, beginRequest, finishRequest } from './records'

function headersObject (headers?: HeadersInit): Record<string, string> | undefined {
  if (!headers) return undefined
  const value: Record<string, string> = Object.create(null)
  new Headers(headers).forEach((item, key) => { value[key] = item })
  return value
}

let pendingBodies = 0
const MAX_BODY_BYTES = 12_000

async function responseSample (response: Response): Promise<string | undefined> {
  const type = response.headers.get('content-type') || ''
  if (pendingBodies >= 4 || !/\b(json|text\/plain)\b/i.test(type) || typeof TextDecoder === 'undefined') return undefined
  const reader = response.clone().body?.getReader()
  if (!reader) return undefined
  pendingBodies++
  const timer = setTimeout(() => { void reader.cancel().catch(() => undefined) }, 2500)
  try {
    const decoder = new TextDecoder()
    let remaining = MAX_BODY_BYTES
    let text = ''
    while (remaining > 0) {
      const { value, done } = await reader.read()
      if (done) break
      text += decoder.decode(value.subarray(0, remaining), { stream: true })
      remaining -= value.byteLength
    }
    return text + decoder.decode()
  } finally {
    clearTimeout(timer)
    void reader.cancel().catch(() => undefined)
    pendingBodies--
  }
}

function installFetch (): void {
  const original = window.fetch
  if (typeof original !== 'function') return
  window.fetch = function (input, init) {
    const pending = original.call(window, input, init)
    try {
      const request = typeof Request !== 'undefined' && input instanceof Request ? input : undefined
      const id = beginRequest(
        init?.method || request?.method || 'GET',
        request?.url || String(input),
        headersObject(init?.headers || request?.headers),
        typeof init?.body === 'string' ? init.body : undefined,
      )
      void pending.then(response => {
        const headers = headersObject(response.headers)
        finishRequest(id, response.status, headers)
        void responseSample(response).then(body => {
          if (body !== undefined) finishRequest(id, response.status, headers, body)
        }).catch(() => undefined)
      }, error => { finishRequest(id, undefined, undefined, undefined, error) }).catch(() => undefined)
    } catch {
      // 采集失败时仍返回同一个 fetch Promise。
    }
    return pending
  }
}

interface XhrRequest {
  method: string
  url: string
  headers: Record<string, string>
}

function installXhr (): void {
  if (typeof XMLHttpRequest === 'undefined') return
  const prototype = XMLHttpRequest.prototype
  const originalOpen = prototype.open
  const originalHeader = prototype.setRequestHeader
  const originalSend = prototype.send
  const pending = new WeakMap<XMLHttpRequest, XhrRequest>()
  prototype.open = function (this: XMLHttpRequest, ...args: [string, string | URL] | Parameters<XMLHttpRequest['open']>) {
    Reflect.apply(originalOpen, this, args)
    pending.set(this, { method: args[0], url: String(args[1]), headers: Object.create(null) })
  }
  prototype.setRequestHeader = function (this: XMLHttpRequest, name: string, value: string) {
    originalHeader.call(this, name, value)
    const request = pending.get(this)
    if (request) request.headers[name] = value
  }
  prototype.send = function (this: XMLHttpRequest, body) {
    const request = pending.get(this)
    if (!request) return originalSend.call(this, body)
    const id = beginRequest(request.method, request.url, request.headers, typeof body === 'string' ? body : undefined)
    const finished = () => {
      try {
        const type = this.getResponseHeader('content-type') || ''
        const result = this.responseType === 'json' ? this.response :
          (!this.responseType || this.responseType === 'text') && /\b(json|text\/plain)\b/i.test(type)
            ? this.responseText : undefined
        finishRequest(id, this.status, this.getAllResponseHeaders(), result, this.status ? undefined : '请求未完成')
      } catch {
        finishRequest(id)
      }
    }
    this.addEventListener('loadend', finished, { once: true })
    try {
      return originalSend.call(this, body)
    } catch (error) {
      this.removeEventListener('loadend', finished)
      finishRequest(id, undefined, undefined, undefined, error)
      throw error
    }
  }
}

export function installBrowser (): void {
  installFetch()
  installXhr()
  window.addEventListener('error', event => addLog('error', [event.error || event.message]))
  window.addEventListener('unhandledrejection', event => addLog('error', [event.reason]))
}

export function isMobileBrowser (): boolean {
  return typeof window !== 'undefined' && /iPhone|iPod|Windows Phone|Android.*Mobile/i.test(window.navigator.userAgent)
}

export async function copyBrowserText (value: string): Promise<void> {
  if (window.navigator.clipboard?.writeText) {
    try {
      await window.navigator.clipboard.writeText(value)
      return
    } catch {
      // 某些内嵌浏览器暴露 Clipboard API，但未开放写入权限。
    }
  }
  const textarea = document.createElement('textarea')
  const previous = document.activeElement
  textarea.value = value
  textarea.readOnly = true
  Object.assign(textarea.style, { position: 'fixed', left: '0', top: '0', opacity: '0' })
  document.body.appendChild(textarea)
  try {
    textarea.select()
    textarea.setSelectionRange(0, value.length)
    if (!document.execCommand('copy')) throw Error('Clipboard unavailable')
  } finally {
    textarea.remove()
    if (previous instanceof HTMLElement) previous.focus()
  }
}

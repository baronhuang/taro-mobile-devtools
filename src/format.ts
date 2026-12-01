const MASK = '[已隐藏]'
const MAX_TEXT = 2800
const MAX_INPUT = 12_000

function isSensitive (key: string, maskCode: boolean): boolean {
  const name = key.toLowerCase().replace(/[^a-z0-9]/g, '')
  return /authorization|cookie|password|passwd|secret|token|sessionid|sessionkey|apikey|credential|privatekey|phonecode|logincode|verificationcode/.test(name)
    || /^(pwd|openid|unionid|phone|phonenumber|mobile|session)$/.test(name)
    || (maskCode && name === 'code')
}

function redactText (text: string, maskCode: boolean): string {
  return text.slice(0, MAX_INPUT)
    .replace(/\b(Bearer|Basic)\s+[^\s"',;]+/gi, '$1 ' + MASK)
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, MASK)
    .replace(/(https?:\/\/)[^/?#\s]+@/gi, '$1' + MASK + '@')
    .replace(/([?&#])([^=&#\s"']+)=([^&#\s"')\]}]+)/g, (match, prefix: string, key: string) => {
      let name = key
      try { name = decodeURIComponent(key) } catch { /* 保留原始参数名。 */ }
      return isSensitive(name, maskCode) ? prefix + key + '=' + MASK : match
    })
    .replace(/\b([\w.-]{1,80})("?\s*[:=]\s*)("(?:\\.|[^"\\])*"?|'[^']*'?|[^&\s,;}\]]+)/g, (match, key: string, separator: string) => (
      isSensitive(key, maskCode) ? key + separator + MASK : match
    ))
    .replace(/(^|[^\d])1[3-9]\d{9}(?!\d)/g, '$1' + MASK)
}

export function formatValue (value: unknown, key = '', maskCode = false): string {
  if (isSensitive(key, maskCode)) return MASK
  const seen = new WeakSet<object>()
  let items = 72

  function visit (entry: unknown, depth: number): unknown {
    if (--items < 0) return '…'
    if (entry == null || typeof entry === 'boolean' || typeof entry === 'number') return entry
    if (typeof entry === 'string') return redactText(entry, maskCode).slice(0, 950)
    if (typeof entry !== 'object') return String(entry).slice(0, 120)
    if (depth >= 4) return '[已折叠]'
    if (seen.has(entry)) return '[循环引用]'
    seen.add(entry)
    if (entry instanceof Error) {
      return { name: entry.name, message: visit(entry.message, depth + 1), stack: visit(entry.stack, depth + 1) }
    }
    if (ArrayBuffer.isView(entry) || entry instanceof ArrayBuffer) return '[二进制数据]'
    const result: Record<string, unknown> = Object.create(null)
    for (const prop of Object.keys(entry).slice(0, 24)) {
      const item = Object.getOwnPropertyDescriptor(entry, prop)
      if (!item) continue
      result[prop.slice(0, 120)] = isSensitive(prop, maskCode)
        ? MASK
        : 'value' in item ? visit(item.value, depth + 1) : '[访问器]'
    }
    seen.delete(entry)
    return Array.isArray(entry) ? Object.values(result) : result
  }

  try {
    if (typeof value === 'string' && value.length <= MAX_INPUT) {
      const input = value.trimStart()
      if (input.startsWith('{') || input.startsWith('[')) {
        try { value = JSON.parse(value) } catch { /* 部分响应只包含有限长度的文本。 */ }
      }
    }
    const output = typeof value === 'string' ? redactText(value, maskCode)
      : value === undefined ? '' : JSON.stringify(visit(value, 0), null, 2)
    return output.length > MAX_TEXT ? output.slice(0, MAX_TEXT) + '…' : output
  } catch {
    return '[无法读取]'
  }
}

export function formatUrl (url: string): string {
  return redactText(url, true).slice(0, 600)
}

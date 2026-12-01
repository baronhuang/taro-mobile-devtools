import Taro from '@tarojs/taro'
import { formatValue } from './format'

type StorageType = '缓存' | 'Local' | 'Session'

export interface StorageEntry {
  key: string
  scope: StorageType
}

export async function listStorage (): Promise<StorageEntry[]> {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEAPP) {
    const { keys } = Taro.getStorageInfoSync()
    return keys.sort().map(key => ({ key, scope: '缓存' }))
  }
  const entries: StorageEntry[] = []
  for (const scope of ['Local', 'Session'] as const) {
    try {
      const storage = scope === 'Local' ? window.localStorage : window.sessionStorage
      entries.push(...Object.keys(storage).sort().map(key => ({ key, scope })))
    } catch {
      // 浏览器可以单独限制当前页面的存储访问。
    }
  }
  return entries
}

export async function readStorage (entry: StorageEntry): Promise<string> {
  if (entry.scope === '缓存') {
    const { data } = await Taro.getStorage({ key: entry.key })
    return formatValue(data, entry.key, true)
  }
  const storage = entry.scope === 'Local' ? window.localStorage : window.sessionStorage
  return formatValue(storage.getItem(entry.key), entry.key, true)
}

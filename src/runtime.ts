import Taro from '@tarojs/taro'
import { installBrowser, isMobileBrowser } from './browser'
import { installConsole } from './console'
import { installWeapp, isWeappDevelopment } from './weapp'

let started = false
const activationListeners = new Set<() => void>()

export function isDevtoolsActive (): boolean {
  return started
}

export function subscribeDevtools (listener: () => void): () => void {
  activationListeners.add(listener)
  return () => { activationListeners.delete(listener) }
}

export function startDevtools ({ force = false }: { force?: boolean } = {}): void {
  if (started) return
  const environment = Taro.getEnv()
  if (environment === Taro.ENV_TYPE.WEB && (force || isMobileBrowser())) {
    installConsole()
    installBrowser()
  } else if (environment === Taro.ENV_TYPE.WEAPP && (force || isWeappDevelopment())) {
    installConsole()
    installWeapp()
  } else {
    return
  }
  started = true
  for (const listener of activationListeners) listener()
}

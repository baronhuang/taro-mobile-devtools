import Taro from '@tarojs/taro'
import { installBrowser, isMobileBrowser } from './browser'
import { installConsole } from './console'
import { installWeapp, isWeappDevelopment } from './weapp'

let started = false

export function isDevtoolsActive (): boolean {
  return started
}

export function startDevtools (): void {
  if (started) return
  const environment = Taro.getEnv()
  if (environment === Taro.ENV_TYPE.WEB && isMobileBrowser()) {
    started = true
    installConsole()
    installBrowser()
  } else if (environment === Taro.ENV_TYPE.WEAPP && isWeappDevelopment()) {
    started = true
    installConsole()
    installWeapp()
  }
}

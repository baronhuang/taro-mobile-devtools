import Taro from '@tarojs/taro'
import { addLog, beginRequest, finishRequest } from './records'

export function installWeapp (): void {
  Taro.addInterceptor(chain => {
    const request = chain.requestParams
    const id = beginRequest(request.method || 'GET', request.url, request.header, request.data)
    try {
      const pending = chain.proceed(request)
      // 留下 Taro 原来的返回值和 RequestTask 方法。
      void Promise.resolve(pending).then(response => {
        finishRequest(id, response?.statusCode, response?.header, response?.data)
      }, error => { finishRequest(id, undefined, undefined, undefined, error) }).catch(() => undefined)
      return pending
    } catch (error) {
      finishRequest(id, undefined, undefined, undefined, error)
      throw error
    }
  })
  Taro.onError?.(message => addLog('error', [message]))
  Taro.onUnhandledRejection?.(event => addLog('error', [event.reason]))
}

export function isWeappDevelopment (): boolean {
  try {
    return Taro.getAccountInfoSync()?.miniProgram?.envVersion === 'develop'
  } catch {
    return false
  }
}

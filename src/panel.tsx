import { Button, Input, ScrollView, Text, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { copyBrowserText } from './browser'
import { DevtoolsLauncher } from './launcher'
import { clearRecords, getRecords, logLevels, subscribe, type LogLevel, type NetworkRecord } from './records'
import { isDevtoolsActive, subscribeDevtools } from './runtime'
import { listStorage, readStorage, type StorageEntry } from './storage'

const tabs = ['Console', 'Network', 'Storage'] as const
type Tab = typeof tabs[number]
type Selection = { type: 'console'; title: string; text: string } | { type: 'network'; request: NetworkRecord } | { type: 'storage'; entry: StorageEntry }

function showTime (time: number): string {
  const date = new Date(time)
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map(unit => String(unit).padStart(2, '0')).join(':')
}

function requestState (request: NetworkRecord): string {
  if (request.elapsed === undefined) return '等待响应'
  if (request.error) return request.error === '请求未完成' ? '未完成' : '请求失败'
  return request.status ? String(request.status) : '无状态码'
}

function requestDetail (request: NetworkRecord): string {
  return [
    request.method + ' ' + request.url,
    '状态：' + requestState(request),
    request.elapsed === undefined ? '' : '耗时：' + request.elapsed + ' ms',
    request.error ? '错误\n' + request.error : '',
    request.requestHeaders ? '请求头\n' + request.requestHeaders : '',
    request.requestBody ? '请求内容\n' + request.requestBody : '',
    request.responseHeaders ? '响应头\n' + request.responseHeaders : '',
    request.responseBody ? '响应内容\n' + request.responseBody : '',
  ].filter(Boolean).join('\n\n')
}

async function copy (content: string): Promise<void> {
  if (Taro.getEnv() === Taro.ENV_TYPE.WEB) {
    await copyBrowserText(content)
  } else {
    await Taro.setClipboardData({ data: content })
  }
}

function DevtoolsSheet ({ close }: { close: () => void }) {
  const { logs, requests } = useSyncExternalStore(subscribe, getRecords)
  const [tab, setTab] = useState<Tab>('Console')
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<LogLevel | 'all'>('all')
  const [entries, setEntries] = useState<StorageEntry[]>([])
  const [storageState, setStorageState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [storageRefresh, setStorageRefresh] = useState(0)
  const [selection, setSelection] = useState<Selection | null>(null)
  const [copyResult, setCopyResult] = useState('')
  const [entryValue, setEntryValue] = useState<string | null>(null)
  const entry = selection?.type === 'storage' ? selection.entry : null

  useEffect(() => {
    if (tab !== 'Storage') return
    let current = true
    setStorageState('loading')
    void listStorage().then(list => {
      if (!current) return
      setEntries(list)
      setStorageState('ready')
    }, () => { if (current) setStorageState('failed') })
    return () => { current = false }
  }, [tab, storageRefresh])

  useEffect(() => {
    if (!entry) return
    let current = true
    setEntryValue(null)
    void readStorage(entry).then(value => {
      if (current) setEntryValue(value || '（空值）')
    }, () => { if (current) setEntryValue('存储项已删除或无法读取') })
    return () => { current = false }
  }, [entry])

  useEffect(() => { setCopyResult('') }, [selection])

  const term = query.trim().toLowerCase()
  const consoleRows = tab === 'Console' ? logs.filter(item =>
    (level === 'all' || item.level === level) && item.text.toLowerCase().includes(term)
  ) : []
  const requestRows = tab === 'Network' ? requests.filter(item =>
    (item.url + ' ' + item.method + ' ' + requestState(item)).toLowerCase().includes(term)
  ) : []
  const storageRows = tab === 'Storage' && storageState === 'ready'
    ? entries.filter(item => item.key.toLowerCase().includes(term)).slice(0, 150) : []
  const empty = tab === 'Console' ? !consoleRows.length : tab === 'Network' ? !requestRows.length : !storageRows.length
  const storageHelp = storageState === 'loading' ? '正在读取存储…' : storageState === 'failed' ? '无法读取存储' : '暂无存储项'
  const emptyText = term ? '没有匹配的记录' : tab === 'Console' ? '暂无日志' : tab === 'Network' ? '暂无网络请求' : storageHelp
  const currentRequest = selection?.type === 'network'
    ? requests.find(item => item.id === selection.request.id) || selection.request : null
  const detailTitle = currentRequest ? '请求详情' : selection?.type === 'console' ? selection.title : entry?.key
  const detailText = currentRequest ? requestDetail(currentRequest)
    : selection?.type === 'console' ? selection.text : entryValue
  const changeTab = (next: Tab) => {
    setTab(next)
    setQuery('')
    setSelection(null)
  }

  return (
    <>
      <View className='mobile-devtools-mask' onClick={close} />
      <View className={'mobile-devtools-sheet' + (Taro.getEnv() === Taro.ENV_TYPE.WEB ? ' mobile-devtools-h5' : '')}>
        <View className='mobile-devtools-header'>
          {selection ? (
            <Button className='mobile-devtools-action' onClick={() => setSelection(null)}>返回</Button>
          ) : null}
          <Text className='mobile-devtools-title'>{detailTitle || '调试工具'}</Text>
          {selection && detailText ? (
            <Button className='mobile-devtools-action' onClick={() => {
              void copy(detailText).then(() => setCopyResult('已复制'), () => setCopyResult('复制失败'))
            }}>{copyResult || '复制'}</Button>
          ) : null}
          <Button className='mobile-devtools-close' aria-label='关闭调试工具' onClick={close}>×</Button>
        </View>

        {selection ? (
          <ScrollView className='mobile-devtools-scroll' scrollY key='detail'>
            <Text className='mobile-devtools-detail' selectable>{detailText ?? '正在读取…'}</Text>
          </ScrollView>
        ) : (
          <>
            <View className='mobile-devtools-tabs'>
              {tabs.map(item => (
                <Button
                  key={item}
                  className={'mobile-devtools-tab' + (item === tab ? ' is-active' : '')}
                  onClick={() => changeTab(item)}
                >{item}</Button>
              ))}
            </View>
            <View className='mobile-devtools-toolbar'>
              <Input className='mobile-devtools-search' value={query} onInput={event => setQuery(event.detail.value)}
                placeholder={tab === 'Console' ? '搜索日志' : tab === 'Network' ? '搜索请求' : '搜索键名'} />
              {tab === 'Storage' ? (
                <Button className='mobile-devtools-action' onClick={() => setStorageRefresh(value => value + 1)}>刷新</Button>
              ) : (
                <Button className='mobile-devtools-action' onClick={() => clearRecords(tab === 'Console' ? 'logs' : 'requests')}>清空</Button>
              )}
            </View>
            {tab === 'Console' ? (
              <View className='mobile-devtools-filters'>
                {(['all', ...logLevels] as const).map(item => (
                  <Button key={item} className={'mobile-devtools-filter' + (item === level ? ' is-active' : '')}
                    onClick={() => setLevel(item)}>{item === 'all' ? '全部' : item.toUpperCase()}</Button>
                ))}
              </View>
            ) : null}
            <ScrollView className='mobile-devtools-scroll' scrollY key={tab}>
              {empty ? <View className='mobile-devtools-empty'>{emptyText}</View> : null}
              {consoleRows.map(item => (
                <View className='mobile-devtools-row' key={item.id}
                  onClick={() => setSelection({ type: 'console', title: item.level.toUpperCase() + ' · ' + showTime(item.at), text: item.text })}>
                  <View className='mobile-devtools-row-meta'>
                    <Text className={'mobile-devtools-label tone-' + item.level}>{item.level.toUpperCase()}</Text>
                    <Text>{showTime(item.at)}</Text>
                  </View>
                  <Text className='mobile-devtools-summary'>{item.text || '（空日志）'}</Text>
                </View>
              ))}
              {requestRows.map(item => (
                <View className='mobile-devtools-row' key={item.id} onClick={() => setSelection({ type: 'network', request: item })}>
                  <View className='mobile-devtools-row-meta'>
                    <Text className='mobile-devtools-label'>{item.method}</Text>
                    <Text className={item.error || (item.status ?? 0) >= 400 ? 'tone-error' : ''}>{requestState(item)}</Text>
                    {item.elapsed === undefined ? null : <Text>{item.elapsed} ms</Text>}
                    <Text className='mobile-devtools-time'>{showTime(item.at)}</Text>
                  </View>
                  <Text className='mobile-devtools-summary'>{item.url}</Text>
                </View>
              ))}
              {storageRows.map(item => (
                <View className='mobile-devtools-row mobile-devtools-storage' key={item.scope + ':' + item.key}
                  onClick={() => setSelection({ type: 'storage', entry: item })}>
                  <Text className='mobile-devtools-label'>{item.scope}</Text>
                  <Text className='mobile-devtools-summary'>{item.key}</Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}
      </View>
    </>
  )
}

export function DevtoolsPanel () {
  const active = useSyncExternalStore(subscribeDevtools, isDevtoolsActive, isDevtoolsActive)
  const [open, setOpen] = useState(false)
  if (!active) return null
  return open ? <DevtoolsSheet close={() => setOpen(false)} /> : (
    <DevtoolsLauncher onOpen={() => setOpen(true)} />
  )
}

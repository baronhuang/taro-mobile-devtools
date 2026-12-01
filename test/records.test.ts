import assert from 'node:assert/strict'
import test from 'node:test'
import { addLog, beginRequest, clearRecords, finishRequest, getRecords } from '../src/records'

test('日志只保留最新 100 条', () => {
  clearRecords('logs')
  for (let i = 0; i < 130; i++) addLog('info', [`record-${i}`])
  const { logs } = getRecords()
  assert.equal(logs.length, 100)
  assert.equal(logs[0].text, 'record-129')
  assert.equal(logs[99].text, 'record-30')
})

test('请求状态和结果保留已脱敏的记录，清空后不会被旧响应恢复', () => {
  clearRecords('requests')
  const id = beginRequest('post', '/login?code=private', { Authorization: 'Bearer private' })
  assert.equal(getRecords().requests[0].elapsed, undefined)
  finishRequest(id, 502, undefined, { code: 'BAD_GATEWAY', access_token: 'private' })
  const request = getRecords().requests[0]
  assert.equal(request.status, 502)
  assert.equal(request.method, 'POST')
  assert.equal(typeof request.elapsed, 'number')
  assert.match(request.responseBody || '', /BAD_GATEWAY/)
  assert.doesNotMatch(JSON.stringify(request), /private/)
  clearRecords('requests')
  finishRequest(id, 200)
  assert.equal(getRecords().requests.length, 0)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { formatUrl, formatValue } from '../src/format'

test('遮蔽 URL 中的账号信息、编码后的授权码和令牌', () => {
  const result = formatUrl('https://user:private@example.test/login?%63ode=private&key=detail#access_token=private')
  assert.doesNotMatch(result, /private/)
  assert.match(result, /key=detail/)
  assert.match(result, /%63ode=\[已隐藏\]/)
})

test('遮蔽嵌套字段和 JSON 文本中的凭证，保留响应业务错误码', () => {
  const result = formatValue({
    code: 'BAD_GATEWAY',
    headers: { Authorization: 'Bearer private', 'Set-Cookie': 'private' },
    data: JSON.stringify({ appSecret: 'private', token: 'private' }),
  })
  assert.match(result, /BAD_GATEWAY/)
  assert.doesNotMatch(result, /private/)
  assert.doesNotMatch(formatValue({ code: 'private' }, '', true), /private/)
})

test('正确处理循环引用并限制超长内容', () => {
  const cyclic: Record<string, unknown> = {}
  cyclic.self = cyclic
  assert.match(formatValue(cyclic), /循环引用/)
  assert.ok(formatValue('x'.repeat(15000)).length <= 2801)
})

import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { clientAddress } from './client-address.ts'

function request(headers: Record<string, string>): Request {
  return new Request('https://app.vednemesicnik.test/', { headers })
}

describe('clientAddress', () => {
  it('believes Fly’s header everywhere', () => {
    let headers = { 'Fly-Client-IP': '203.0.113.7', 'X-Forwarded-For': '198.51.100.1' }
    assert.equal(clientAddress(request(headers), { NODE_ENV: 'production' }), '203.0.113.7')
    assert.equal(clientAddress(request(headers), { NODE_ENV: 'test' }), '203.0.113.7')
  })

  it('reads the first forwarded address only outside production', () => {
    let headers = { 'X-Forwarded-For': '198.51.100.1, 203.0.113.9' }
    assert.equal(clientAddress(request(headers), { NODE_ENV: 'development' }), '198.51.100.1')
    assert.equal(clientAddress(request(headers), { NODE_ENV: 'production' }), 'unknown')
  })

  it('puts a request without either header in one bucket', () => {
    assert.equal(clientAddress(request({}), { NODE_ENV: 'test' }), 'local')
    assert.equal(clientAddress(request({}), {}), 'unknown')
  })
})

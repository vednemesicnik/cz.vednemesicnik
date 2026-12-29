import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { createFakeRegistry } from './fake-registry.server.ts'

describe('the fake register', () => {
  it('reaches every state the form draws from an IČO alone', async () => {
    let registry = createFakeRegistry()

    let withTaxNumber = await registry.lookup('1010 1013')
    let withoutTaxNumber = await registry.lookup('20202020')

    assert.equal(withTaxNumber.status === 'found' && withTaxNumber.party.taxNumber, 'CZ10101013')
    assert.equal(withoutTaxNumber.status === 'found' && withoutTaxNumber.party.taxNumber, '')
    assert.deepEqual(await registry.lookup('30303030'), { status: 'unreachable' })
    assert.deepEqual(await registry.lookup('40404040'), { status: 'not-found' })
  })
})

import { describe, it } from 'remix/test'

import { appAddress } from './app-address.ts'
import * as assert from './assert.ts'

const NAME = 'SOURCE_URL_PUBLIKACE'

describe('appAddress', () => {
  it('gives the address without its trailing slash, and nothing for a variable unset or empty', () => {
    assert.deepEqual(appAddress({ [NAME]: 'https://publikace.vednemesicnik.test/' }, NAME), {
      origin: 'https://publikace.vednemesicnik.test',
      url: 'https://publikace.vednemesicnik.test',
    })
    assert.equal(appAddress({}, NAME), null)
    assert.equal(appAddress({ [NAME]: '' }, NAME), null)
  })

  it('takes http: only outside production', () => {
    let address = 'http://127.0.0.1:44110'
    assert.equal(appAddress({ NODE_ENV: 'development', [NAME]: address }, NAME)?.url, address)
    assert.throws(() => appAddress({ NODE_ENV: 'production', [NAME]: address }, NAME), {
      message: 'SOURCE_URL_PUBLIKACE musí začínat https://.',
    })
  })

  it('refuses what is not an address in Czech', () => {
    assert.throws(() => appAddress({ [NAME]: 'publikace' }, NAME), {
      message: 'SOURCE_URL_PUBLIKACE není adresa.',
    })
    assert.throws(() => appAddress({ NODE_ENV: 'test', [NAME]: 'ftp://publikace.test' }, NAME), {
      message: 'SOURCE_URL_PUBLIKACE musí začínat https://.',
    })
  })
})

import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { isHttpsUrl } from './https-url.ts'

describe('isHttpsUrl', () => {
  it('takes an https: address with a host', () => {
    assert.equal(isHttpsUrl('https://docs.external.test/tabulka?list=1#radek'), true)
  })

  it('refuses every other scheme and what is no address', () => {
    for (let url of [
      'http://docs.external.test',
      'javascript:alert(1)',
      'data:text/html,ahoj',
      'docs.external.test',
      'https://',
      'https:docs.external.test',
      'https:/docs.external.test',
      'https:\\\\docs.external.test',
      '\u0001https://docs.external.test',
      '',
    ]) {
      assert.equal(isHttpsUrl(url), false, url)
    }
  })
})

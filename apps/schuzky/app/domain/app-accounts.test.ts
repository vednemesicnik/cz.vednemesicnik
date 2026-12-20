import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isAppAccount } from './app-accounts.ts'

describe('isAppAccount', () => {
  it('knows the accounts the apps work as and send from', () => {
    for (let name of [
      'schuzky.app',
      'Publikace.App',
      'oznameni',
      'schuzky',
      'publikace',
      'zadosti',
    ]) {
      assert.equal(isAppAccount(`${name}@vednemesicnik.test`, 'vednemesicnik.test'), true, name)
    }
  })

  it('leaves people alone, whatever their name holds', () => {
    for (let name of ['app', 'jan.appelt', 'zadosti.novak', 'marie.horakova']) {
      assert.equal(isAppAccount(`${name}@vednemesicnik.test`, 'vednemesicnik.test'), false, name)
    }
  })

  it('leaves the same names outside the domain alone', () => {
    for (let name of ['publikace', 'jan.app']) {
      assert.equal(isAppAccount(`${name}@external.test`, 'vednemesicnik.test'), false, name)
    }
  })
})

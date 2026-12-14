import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { isAppAccount } from './app-accounts.ts'

describe('isAppAccount', () => {
  it('knows the accounts the apps work as and send from', () => {
    for (let name of ['schuzky.app', 'Publikace.App', 'oznameni', 'schuzky', 'publikace', 'ucty']) {
      assert.equal(isAppAccount(`${name}@vednemesicnik.test`), true, name)
    }
  })

  it('leaves people alone, whatever their name holds', () => {
    for (let name of ['app', 'jan.appelt', 'ucty.novak', 'marie.horakova']) {
      assert.equal(isAppAccount(`${name}@vednemesicnik.test`), false, name)
    }
  })
})

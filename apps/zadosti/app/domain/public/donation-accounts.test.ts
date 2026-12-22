import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { readDonationAccounts } from './donation-accounts.ts'

describe('the accounts of a donation', () => {
  it('leaves out an empty one, unless every one is', () => {
    assert.deepEqual(readDonationAccounts(['', '1234567899/0800', ' ']), {
      accounts: ['1234567899/0800'],
      problems: new Map(),
    })
    assert.deepEqual(readDonationAccounts(['', '']), {
      accounts: [],
      problems: new Map([[0, 'format']]),
    })
  })

  it('names the earlier place of an account written twice, whatever its form', () => {
    let { accounts, problems } = readDonationAccounts([
      '19000107/0300',
      '19-2000145399/0800',
      'CZ65 0800 0000 1920 0014 5399',
    ])
    assert.deepEqual(accounts, ['19000107/0300', '19-2000145399/0800'])
    assert.deepEqual(problems, new Map([[2, { sameAs: 1 }]]))
  })
})

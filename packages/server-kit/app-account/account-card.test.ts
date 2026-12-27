import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { accountCard, type AccountWords } from './account-card.ts'
import { connectHint, refusalMessage } from './connection-words.ts'

const EXPECTED = 'schuzky.app@vednemesicnik.test'
const WORDS: AccountWords = {
  permission: 'pracovat s kalendáři',
  texts: {
    connected: 'Pod tímto účtem aplikace čte kalendáře.',
    disconnected: 'Připojte účet znovu.',
    'not-connected': 'Připojte účet.',
  },
}

describe('accountCard', () => {
  it('takes the text of the account’s state and asks for the app’s permission', () => {
    for (let status of ['connected', 'disconnected', 'not-connected'] as const) {
      assert.deepEqual(accountCard({ expectedEmail: EXPECTED, refusal: null, status }, WORDS), {
        expectedEmail: EXPECTED,
        hint: connectHint(EXPECTED, WORDS.permission),
        refusal: null,
        status,
        text: WORDS.texts[status],
      })
    }
  })

  it('says why the last return was refused, by whether the account is connected', () => {
    let refusal = { reason: 'missing-scope' } as const
    for (let status of ['connected', 'disconnected'] as const) {
      assert.equal(
        accountCard({ expectedEmail: EXPECTED, refusal, status }, WORDS).refusal,
        refusalMessage(refusal, {
          expectedEmail: EXPECTED,
          isConnected: status === 'connected',
          permission: WORDS.permission,
        }),
      )
    }
  })
})

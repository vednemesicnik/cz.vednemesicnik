import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import type { ConnectionRefusal } from './connection.ts'
import {
  accountBannerText,
  connectedToast,
  connectHint,
  refusalMessage,
} from './connection-words.ts'

const EXPECTED = 'publikace.app@vednemesicnik.test'
const PERMISSION = 'pracovat se soubory na Disku'

describe('the words around connecting an app’s account (fxmhsx1r)', () => {
  it('names the account in full where it is picked, and shortly once it is connected', () => {
    assert.equal(
      connectHint(EXPECTED, PERMISSION),
      'V\u00a0Googlu vyberte účet publikace.app@vednemesicnik.test a\u00a0povolte aplikaci pracovat se soubory na Disku.',
    )
    assert.equal(connectedToast(EXPECTED), 'Účet publikace.app@ je připojený.')
  })

  it('asks in the banner to connect the account, or to connect it again', () => {
    let without = 'Bez něj nejde zakládat vydání.'
    assert.deepEqual(
      [
        accountBannerText('not-connected', EXPECTED, without),
        accountBannerText('disconnected', EXPECTED, without),
      ],
      [
        'Připojte účet publikace.app@. Bez něj nejde zakládat vydání.',
        'Znovu připojte účet publikace.app@. Bez něj nejde zakládat vydání.',
      ],
    )
  })

  it('says each refusal, and only that the account still is connected when it is', () => {
    let refusals: ConnectionRefusal[] = [
      { email: 'jan.novak@vednemesicnik.test', reason: 'wrong-account' },
      { reason: 'missing-scope' },
      { reason: 'failed' },
    ]
    let sayEach = (isConnected: boolean) =>
      refusals.map((refusal) =>
        refusalMessage(refusal, { expectedEmail: EXPECTED, isConnected, permission: PERMISSION }),
      )

    assert.deepEqual(sayEach(false), [
      'Vyberte v\u00a0Googlu účet publikace.app@vednemesicnik.test. Účet jan.novak@vednemesicnik.test připojit nejde.',
      'Povolte v\u00a0Googlu aplikaci pracovat se soubory na Disku. Bez tohoto povolení účet připojit nejde.',
      'Zkuste účet připojit znovu.',
    ])
    let stillConnected =
      'Účet publikace.app@ už je připojený. Váš pokus o\u00a0připojení se nepodařil, ale účet zůstává připojený.'
    assert.deepEqual(sayEach(true), [stillConnected, stillConnected, stillConnected])
  })
})

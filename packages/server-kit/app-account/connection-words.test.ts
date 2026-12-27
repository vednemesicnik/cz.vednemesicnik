import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import type { ConnectionRefusal } from './connection.ts'
import { connectedToast, connectHint, refusalMessage } from './connection-words.ts'

const EXPECTED = 'publikace.app@vednemesicnik.test'
const PERMISSION = 'pracovat se soubory na Disku'

/** The tied text as typed: `tied` keeps one-letter words with the next one. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('the words around connecting an app’s account (fxmhsx1r)', () => {
  it('names the account in full where it is picked, and shortly once it is connected', () => {
    assert.equal(
      connectHint(EXPECTED, PERMISSION),
      'V\u00a0Googlu vyberte účet publikace.app@vednemesicnik.test a\u00a0povolte aplikaci pracovat se soubory na Disku.',
    )
    assert.equal(connectedToast(EXPECTED), 'Účet publikace.app@ je připojený.')
  })

  it('says each refusal, and only that the account still is connected when it is', () => {
    let refusals: ConnectionRefusal[] = [
      { email: 'jan.novak@vednemesicnik.test', reason: 'wrong-account' },
      { reason: 'missing-scope' },
      { reason: 'failed' },
    ]
    let sayEach = (isConnected: boolean) =>
      refusals.map((refusal) =>
        plain(
          refusalMessage(refusal, { expectedEmail: EXPECTED, isConnected, permission: PERMISSION }),
        ),
      )

    assert.deepEqual(sayEach(false), [
      'Vyberte v Googlu účet publikace.app@vednemesicnik.test. Účet jan.novak@vednemesicnik.test připojit nejde.',
      'Povolte v Googlu aplikaci pracovat se soubory na Disku. Bez tohoto povolení účet připojit nejde.',
      'Zkuste účet připojit znovu.',
    ])
    let stillConnected =
      'Účet publikace.app@ už je připojený. Váš pokus o připojení se nepodařil, ale účet zůstává připojený.'
    assert.deepEqual(sayEach(true), [stillConnected, stillConnected, stillConnected])
  })
})

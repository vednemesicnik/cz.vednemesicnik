import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import {
  connectedToast,
  connectHint,
  disconnectedBanner,
  notConnectedBanner,
  refusalMessage,
} from './app-account.ts'

const EXPECTED = 'schuzky.app@vednemesicnik.test'

/** The tied text as typed: `tied` keeps one-letter words with the next one. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('the words of the app’s account (kxeqmj6f, fxmhsx1r)', () => {
  it('names the account in full where it is picked, and shortly elsewhere', () => {
    assert.equal(
      plain(connectHint(EXPECTED)),
      'V Googlu vyberte účet schuzky.app@vednemesicnik.test a povolte aplikaci pracovat s kalendáři a adresářem.',
    )
    assert.equal(connectedToast(EXPECTED), 'Účet schuzky.app@ je připojený.')
    assert.equal(
      plain(notConnectedBanner(EXPECTED)),
      'Připojte účet schuzky.app@. Bez něj se u termínů neukáže obsazenost, při pozvání se nenabídnou lidé ani skupiny z adresáře a schůzku nelze zapsat do kalendáře spolku.',
    )
    assert.match(disconnectedBanner(EXPECTED), /^Znovu připojte účet schuzky\.app@\. Bez/)
  })

  it('says each refusal, and only that the account still is connected when it is', () => {
    let refusals = [
      { email: 'jan.novak@vednemesicnik.test', reason: 'wrong-account' },
      { reason: 'missing-scope' },
      { reason: 'failed' },
    ] as const

    assert.deepEqual(
      refusals.map((refusal) => plain(refusalMessage(refusal, EXPECTED, false))),
      [
        'Vyberte v Googlu účet schuzky.app@vednemesicnik.test. Účet jan.novak@vednemesicnik.test připojit nejde.',
        'Povolte v Googlu aplikaci pracovat s kalendáři a adresářem. Bez tohoto povolení účet připojit nejde.',
        'Zkuste účet připojit znovu.',
      ],
    )
    for (let refusal of refusals) {
      assert.equal(
        plain(refusalMessage(refusal, EXPECTED, true)),
        'Účet schuzky.app@ už je připojený. Váš pokus o připojení se nepodařil, ale účet zůstává připojený.',
      )
    }
  })
})

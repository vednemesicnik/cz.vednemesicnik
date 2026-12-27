import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_WORDS, disconnectedBanner, notConnectedBanner } from './app-account.ts'

const EXPECTED = 'schuzky.app@vednemesicnik.test'

/** The tied text as typed: `tied` keeps one-letter words with the next one. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('the words of the app’s account (kxeqmj6f)', () => {
  it('asks Google for the calendars and the directory', () => {
    assert.equal(plain(ACCOUNT_WORDS.permission), 'pracovat s kalendáři a adresářem')
  })

  it('names the account short in the banners', () => {
    assert.equal(
      plain(notConnectedBanner(EXPECTED)),
      'Připojte účet schuzky.app@. Bez něj se u termínů neukáže obsazenost, při pozvání se nenabídnou lidé ani skupiny z adresáře a schůzku nelze zapsat do kalendáře spolku.',
    )
    assert.match(disconnectedBanner(EXPECTED), /^Znovu připojte účet schuzky\.app@\. Bez/)
  })
})

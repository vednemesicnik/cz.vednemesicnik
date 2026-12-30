import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_WORDS, WITHOUT_ACCOUNT } from './app-account.ts'

/** The tied text as typed: `tied` keeps one-letter words with the next one. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('the words of the app’s account (kxeqmj6f)', () => {
  it('asks Google for the calendars and the directory', () => {
    assert.equal(plain(ACCOUNT_WORDS.permission), 'pracovat s kalendáři a adresářem')
  })

  it('says in the banner what does not work until the account is connected', () => {
    assert.equal(
      plain(WITHOUT_ACCOUNT),
      'Bez něj se u termínů neukáže obsazenost, při pozvání se nenabídnou lidé ani skupiny z adresáře a schůzku nelze zapsat do kalendáře spolku.',
    )
  })
})

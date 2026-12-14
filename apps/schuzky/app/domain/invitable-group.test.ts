import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { closedGroupRefusal, removedGroupMessage } from './invitable-group.ts'

/** The text with ordinary spaces. */
function plain(text: string | undefined): string {
  return (text ?? '').replaceAll(' ', ' ')
}

describe('closedGroupRefusal', () => {
  it('asks for the address to be checked and calls the group closed only on a condition', () => {
    let { error, note } = closedGroupRefusal(null)
    assert.match(plain(error), /^Zkontrolujte adresu skupiny\./)
    assert.match(plain(note?.title), /^Když je adresa správně,/)
    assert.match(plain(note?.text), /^Lidi z ní zvěte jednotlivě\. Otevřít ji může/)
  })

  it('names the nested group, whose address is right, and repeats no step in the note', () => {
    let { error, note } = closedGroupRefusal('vedeni@vednemesicnik.test')
    assert.match(plain(error), /^Zvěte lidi .* skupina vedeni@vednemesicnik\.test,/)
    assert.match(plain(note?.text), /^Otevřít ji může/)
  })
})

describe('removedGroupMessage', () => {
  it('names the group, or gives its address without quotes', () => {
    assert.equal(
      plain(removedGroupMessage('web@vednemesicnik.test', 'Redakce webu')),
      'Skupina „Redakce webu“ se v Nové schůzce už nenabízí.',
    )
    assert.equal(
      plain(removedGroupMessage('web@vednemesicnik.test', null)),
      'Skupina web@vednemesicnik.test se v Nové schůzce už nenabízí.',
    )
  })
})

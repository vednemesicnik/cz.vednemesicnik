import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { removedMessage, stillInGroup } from './removal-words.ts'

function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('the words of taking solvers off', () => {
  it('names one, several or everybody still in the group', () => {
    let members = ['Jana Nováková', 'Marie Horáková']
    assert.equal(
      plain(stillInGroup(members.slice(1), false)),
      'Odškrtněte jméno, které je podle ověření stále ve skupině: Marie Horáková. Nikdo nebyl odebrán.',
    )
    assert.equal(
      plain(stillInGroup(members, false)),
      'Odškrtněte jména, která jsou podle ověření stále ve skupině: Jana Nováková, Marie Horáková. Nikdo nebyl odebrán.',
    )
    assert.equal(
      plain(stillInGroup(members, true)),
      'Teď nejde odebrat nikoho. Podle ověření stále ve skupině: Jana Nováková, Marie Horáková.',
    )
  })

  it('says whom the task lost, and that it went back', () => {
    assert.equal(
      plain(removedMessage(9, ['Tomáš Dvořák'], false)),
      'Úkol #9 už neřeší: Tomáš Dvořák.',
    )
    assert.equal(
      plain(removedMessage(9, ['Tomáš Dvořák'], true)),
      'Úkol #9 je zpět ve sloupci K řešení a už ho neřeší: Tomáš Dvořák.',
    )
  })
})

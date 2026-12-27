import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { peopleText } from './board-page-words.ts'

describe('peopleText', () => {
  it('names one or two people and counts from the third on', () => {
    let names = ['Vy', 'Eliška Procházková', 'Tomáš Dvořák', 'Marie Horáková', 'Eva Malá', 'Jan']
    let texts = names.map((_, index) => peopleText(names.slice(0, index + 1)))
    assert.deepEqual(
      texts.map((text) => text.replaceAll(NBSP, ' ')),
      [
        'Vy',
        'Vy a Eliška Procházková',
        'Vy a 2 další',
        'Vy a 3 další',
        'Vy a 4 další',
        'Vy a 5 dalších',
      ],
    )
  })
})

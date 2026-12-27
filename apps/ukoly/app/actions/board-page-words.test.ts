import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import { emptyColumn, peopleText } from './board-page-words.ts'

describe('emptyColumn (11c)', () => {
  it('says why the filter leaves a column empty', () => {
    let texts = (
      ['all', 'none', { ids: ['jana'] }, { ids: ['eva'] }, { ids: ['jana', 'eva'] }] as const
    ).map((filter) =>
      (['backlog', 'started'] as const).map((state) =>
        emptyColumn(state, filter, 'jana').replaceAll(NBSP, ' '),
      ),
    )
    let backlog = 'Úkoly v zásobníku nemají řešitele.'
    assert.deepEqual(texts, [
      ['Žádný úkol.', 'Žádný úkol.'],
      ['Žádný úkol.', 'Rozpracované a hotové úkoly řešitele mají.'],
      [backlog, 'Žádný váš úkol.'],
      [backlog, 'Žádný úkol vybraného řešitele.'],
      [backlog, 'Žádný úkol vybraných řešitelů.'],
    ])
  })
})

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

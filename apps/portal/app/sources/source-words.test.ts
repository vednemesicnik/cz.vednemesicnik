import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { answerAge, cardFigure, VOTING_DUE, waitingMeta } from './source-words.ts'

/* Thursday 17 Dec 2026, 10:00 in Prague. */
const AT = Temporal.Instant.from('2026-12-17T09:00:00Z')

function plain(text: string | undefined): string | undefined {
  return text?.replaceAll('\u00a0', ' ')
}

function meta(card: { count: number; dueOn?: string; oldestAt?: string }, due?: typeof VOTING_DUE) {
  let shown = waitingMeta(
    {
      count: card.count,
      dueOn: card.dueOn === undefined ? null : Temporal.PlainDate.from(card.dueOn),
      oldestAt: card.oldestAt === undefined ? null : Temporal.Instant.from(card.oldestAt),
    },
    AT,
    due,
  )
  return shown === null ? null : { isLate: shown.isLate, text: plain(shown.text) }
}

describe('the words of a source card', () => {
  it('writes a figure, or a count of its total', () => {
    assert.equal(cardFigure(3, null), '3')
    assert.equal(cardFigure(9, 14), '9 z 14')
  })

  it('says the nearest due day, late once it has passed', () => {
    assert.deepEqual(meta({ count: 3, dueOn: '2026-12-21' }), {
      isLate: false,
      text: 'nejbližší termín po 21. 12.',
    })
    assert.deepEqual(meta({ count: 1, dueOn: '2026-12-17' }), {
      isLate: false,
      text: 'termín čt 17. 12.',
    })
    assert.deepEqual(meta({ count: 2, dueOn: '2026-12-16' }), {
      isLate: true,
      text: 'termín 16. 12. už byl',
    })
  })

  it('says when voting ends on the card of Schůzky, the same for any count', () => {
    for (let count of [1, 3]) {
      assert.deepEqual(meta({ count, dueOn: '2026-12-21' }, VOTING_DUE), {
        isLate: false,
        text: 'nejbližší konec hlasování po 21. 12.',
      })
    }
    assert.deepEqual(meta({ count: 2, dueOn: '2026-12-16' }, VOTING_DUE), {
      isLate: true,
      text: 'hlasování skončilo 16. 12.',
    })
    assert.equal(meta({ count: 1 }, VOTING_DUE), null)
  })

  it('says since when the oldest waits, by the clock today and in days before', () => {
    assert.deepEqual(meta({ count: 2, oldestAt: '2026-12-17T08:14:00Z' }), {
      isLate: false,
      text: 'nejdéle čeká od 9:14',
    })
    assert.equal(meta({ count: 1, oldestAt: '2026-12-16T08:00:00Z' })?.text, 'čeká 1 den')
    assert.equal(meta({ count: 2, oldestAt: '2026-12-13T08:00:00Z' })?.text, 'nejdéle čeká 4 dny')
    assert.equal(meta({ count: 2, oldestAt: '2026-12-01T08:00:00Z' })?.text, 'nejdéle čeká 16 dní')
  })

  it('says nothing under a card with no time', () => {
    assert.equal(meta({ count: 2 }), null)
  })

  it('says when an answer was taken: today, yesterday or on a day before', () => {
    assert.equal(plain(answerAge(Temporal.Instant.from('2026-12-17T08:40:00Z'), AT)), 'stav v 9:40')
    assert.equal(
      plain(answerAge(Temporal.Instant.from('2026-12-16T17:05:00Z'), AT)),
      'stav včera v 18:05',
    )
    assert.equal(
      plain(answerAge(Temporal.Instant.from('2026-12-12T17:05:00Z'), AT)),
      'stav 12. 12. v 18:05',
    )
  })
})

import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { MAX_CARDS, readAnswer, writeCards } from './answer.ts'
import type { Source } from './catalogue.ts'

const ORIGIN = 'https://zdroj.vednemesicnik.test'
const SOURCE: Source = {
  freshFor: Temporal.Duration.from({ seconds: 30 }),
  isSlow: false,
  kinds: {
    progress: { group: 'progress', title: 'Postup' },
    requests: { group: 'waiting', title: 'Žádosti' },
  },
  label: 'Zdroj',
  name: 'zdroj',
}

function read(body: unknown) {
  return readAnswer(JSON.stringify(body), SOURCE, ORIGIN)
}

describe('a source’s answer', () => {
  it('keeps a card’s count, link, times and total, and drops every other field', () => {
    let answer = read({
      cards: [
        {
          count: 2,
          dueOn: '2026-12-21',
          email: 'eva.mala@vednemesicnik.test',
          href: `${ORIGIN}/requests`,
          kind: 'requests',
          names: ['Petr Malý'],
          oldestAt: '2026-12-14T08:00:00Z',
        },
        { count: 9, href: `${ORIGIN}/issue`, kind: 'progress', title: 'VDM', total: 14 },
      ],
      note: 'more',
    })
    assert.deepEqual(answer, {
      cards: [
        {
          count: 2,
          dueOn: Temporal.PlainDate.from('2026-12-21'),
          href: `${ORIGIN}/requests`,
          kind: 'requests',
          oldestAt: Temporal.Instant.from('2026-12-14T08:00:00Z'),
          total: null,
        },
        {
          count: 9,
          dueOn: null,
          href: `${ORIGIN}/issue`,
          kind: 'progress',
          oldestAt: null,
          total: 14,
        },
      ],
      dropped: [],
      ok: true,
    })
  })

  it('leaves out a card that breaks the contract and names the field it failed on', () => {
    let good = { count: 1, href: `${ORIGIN}/a`, kind: 'requests' }
    let answer = read({
      cards: [
        good,
        { ...good, kind: 'unknown' },
        { ...good, kind: 'toString' },
        { ...good, count: 10_000 },
        { ...good, count: 1.5 },
        { ...good, href: 'https://jinam.external.test/a' },
        { ...good, href: 'https://user:secret@zdroj.vednemesicnik.test/a' },
        { ...good, oldestAt: 'včera' },
        { ...good, dueOn: '2026-12-21T10:00:00Z' },
        { count: 9, href: `${ORIGIN}/a`, kind: 'progress', total: 8 },
      ],
    })
    assert.ok(answer.ok)
    assert.equal(answer.cards.length, 1)
    assert.deepEqual(answer.dropped, [
      'kind',
      'kind',
      'count',
      'count',
      'href',
      'href',
      'oldestAt',
      'dueOn',
      'total',
    ])
  })

  it('keeps a total of 0 and ignores a total on a waiting card', () => {
    let answer = read({
      cards: [
        { count: 0, href: `${ORIGIN}/a`, kind: 'progress', total: 0 },
        { count: 1, href: `${ORIGIN}/b`, kind: 'requests', total: 5 },
      ],
    })
    assert.ok(answer.ok)
    assert.deepEqual(
      answer.cards.map((card) => card.total),
      [0, null],
    )
  })

  it('refuses an answer that is no JSON, has no list of cards or carries too many', () => {
    let card = { count: 1, href: `${ORIGIN}/a`, kind: 'requests' }
    assert.deepEqual(readAnswer('<html>', SOURCE, ORIGIN), { ok: false, reason: 'not JSON' })
    assert.deepEqual(read({ items: [] }), { ok: false, reason: 'no list of cards' })
    assert.deepEqual(read({ cards: Array.from({ length: MAX_CARDS + 1 }, () => card) }), {
      ok: false,
      reason: `more than ${MAX_CARDS} cards`,
    })
  })

  it('reads back the cards it wrote', () => {
    let first = read({
      cards: [
        { count: 3, dueOn: '2026-12-21', href: `${ORIGIN}/a`, kind: 'requests' },
        { count: 9, href: `${ORIGIN}/b`, kind: 'progress', total: 14 },
      ],
    })
    assert.ok(first.ok)
    assert.deepEqual(readAnswer(writeCards(first.cards), SOURCE, ORIGIN), first)
  })
})

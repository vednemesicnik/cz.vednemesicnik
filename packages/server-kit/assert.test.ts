import * as remix from 'remix/assert'
import { describe, it } from 'remix/test'

import * as assert from './assert.ts'

const TIMES: [name: string, time: unknown, other: unknown][] = [
  ['an instant', instant('2026-12-01T08:00:00Z'), instant('2026-12-01T08:00:00.000000001Z')],
  ['a day', Temporal.PlainDate.from('2026-12-01'), Temporal.PlainDate.from('2027-12-01')],
  ['an hour', Temporal.PlainTime.from('18:00'), Temporal.PlainTime.from('18:01')],
  [
    'a day with its hour',
    Temporal.PlainDateTime.from('2026-12-01T18:00'),
    Temporal.PlainDateTime.from('2026-12-01T18:01'),
  ],
  [
    'an instant in another zone',
    instant('2026-12-01T08:00:00Z').toZonedDateTimeISO('Europe/Prague'),
    instant('2026-12-01T08:00:00Z').toZonedDateTimeISO('Europe/London'),
  ],
  ['a duration', Temporal.Duration.from({ hours: 1 }), Temporal.Duration.from({ hours: 2 })],
]

function instant(text: string): Temporal.Instant {
  return Temporal.Instant.from(text)
}

function fails(compare: () => void): void {
  remix.throws(compare, remix.AssertionError)
}

describe('deepEqual with times', () => {
  for (let [name, time, other] of TIMES) {
    it(`tells ${name} from another, wherever it sits`, () => {
      for (let holding of [
        (value: unknown) => value,
        (value: unknown) => ({ at: value }),
        (value: unknown) => [{ entry: { at: value } }],
        (value: unknown) => new Map([['at', value]]),
        (value: unknown) => new Set([value]),
      ]) {
        assert.deepEqual(holding(time), holding(time))
        fails(() => assert.deepEqual(holding(time), holding(other)))
        assert.notDeepEqual(holding(time), holding(other))
      }
      fails(() => assert.partialDeepEqual({ at: time, id: 1 }, { at: other }))
      assert.partialDeepEqual({ at: time, id: 1 }, { at: time })
    })
  }

  it('tells a time from its text, from nothing and from a time of another type', () => {
    let at = instant('2026-12-01T08:00:00Z')
    fails(() => assert.deepEqual({ at }, { at: String(at) }))
    fails(() => assert.deepEqual({ at }, { at: null }))
    fails(() => assert.deepEqual({ at }, { at: Temporal.PlainDate.from('2026-12-01') }))
  })

  it('keeps two equal times in a set or a map as two', () => {
    let at = () => instant('2026-12-01T08:00:00Z')
    fails(() => assert.deepEqual(new Set([at(), at()]), new Set([at()])))
    fails(() =>
      assert.deepEqual(
        new Map([
          [at(), 1],
          [at(), 2],
        ]),
        new Map([[at(), 2]]),
      ),
    )
  })

  it('tells one instance used twice from another used twice', () => {
    let at = instant('2026-12-01T08:00:00Z')
    let later = instant('2026-12-01T09:00:00Z')
    fails(() => assert.partialDeepEqual([at, at], [later]))
    fails(() =>
      assert.deepEqual(new Set([{ at }, { at }]), new Set([{ at: later }, { at: later }])),
    )
  })

  it('reports both times as text', () => {
    remix.throws(
      () =>
        assert.deepEqual(
          { at: instant('2026-12-01T08:00:00Z') },
          { at: instant('2027-12-01T08:00:00Z') },
        ),
      {
        actual: { at: { 'Temporal.Instant': '2026-12-01T08:00:00Z' } },
        expected: { at: { 'Temporal.Instant': '2027-12-01T08:00:00Z' } },
      },
    )
  })
})

describe('deepEqual without times', () => {
  it('stays as strict as remix/assert', () => {
    class Entry {
      id = 1
    }
    class Entries extends Map {}
    class Names extends Set {}
    class List extends Array {}
    let pairs: [actual: unknown, expected: unknown][] = [
      [{ id: 1 }, { id: '1' }],
      [{ id: 1, note: undefined }, { id: 1 }],
      [new Entry(), { id: 1 }],
      [Object.assign(Object.create(null), { id: 1 }), { id: 1 }],
      [Object.assign([], { length: 1 }), [undefined]],
      [Object.assign([1], { index: 0 }), [1]],
      [{ [Symbol.for('id')]: 1 }, { [Symbol.for('id')]: 2 }],
      [new Entries(), new Map()],
      [new Names(), new Set()],
      [new List(), []],
      [Object.assign(new Set([1]), { note: 'a' }), new Set([1])],
      [new Date(0), new Date(1)],
      [new Error('one'), new Error('two')],
      [new Uint8Array([1]), new Uint8Array([2])],
    ]
    for (let [actual, expected] of pairs) {
      fails(() => remix.deepEqual(actual, expected))
      fails(() => assert.deepEqual(actual, expected))
      assert.deepEqual(actual, actual)
    }
  })

  it('reads a value that holds itself', () => {
    type Node = { at: Temporal.Instant; self?: Node }
    let node = (text: string) => {
      let made: Node = { at: instant(text) }
      made.self = made
      return made
    }
    assert.deepEqual(node('2026-12-01T08:00:00Z'), node('2026-12-01T08:00:00Z'))
    fails(() => assert.deepEqual(node('2026-12-01T08:00:00Z'), node('2026-12-02T08:00:00Z')))
  })
})

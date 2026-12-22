import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type ContributionKind,
  countSuggestions,
  type Dismissal,
  type Holder,
  suggestedSince,
  waitingOf,
} from './suggestion-rule.ts'

const EMAIL = 'anna@external.test'

function instant(text: string): Temporal.Instant {
  return Temporal.Instant.from(text)
}

function sent(at: string, kind: ContributionKind = 'article', email = EMAIL) {
  return { at: instant(at), email, kind }
}

function outside(leftOn: string | null, emails = [EMAIL]): Holder {
  return {
    emails,
    isInNewsroom: false,
    leftOn: leftOn === null ? null : Temporal.PlainDate.from(leftOn),
  }
}

const IN_NEWSROOM: Holder = { emails: [EMAIL], isInNewsroom: true, leftOn: null }

function decided(
  reason: Dismissal['reason'],
  at: string,
  kind: ContributionKind = 'article',
): Dismissal {
  return { at: instant(at), email: EMAIL, kind, reason }
}

/** Whether what was sent at each of the moments proposes its sender. */
function proposes(
  moments: readonly string[],
  { dismissals = [], people = [] }: { dismissals?: Dismissal[]; people?: Holder[] },
): boolean[] {
  return moments.map((at) => waitingOf([sent(at)], dismissals, people).length === 1)
}

describe('whether a contribution proposes its sender', () => {
  it('does for an address nobody has, however it was typed', () => {
    assert.deepEqual(proposes(['2026-12-01T09:00:00Z'], {}), [true])
    let typed = [sent('2026-12-01T09:00:00Z', 'article', ' Anna@External.test ')]
    assert.equal(waitingOf(typed, [], [outside(null)]).length, 1)
    assert.equal(waitingOf(typed, [], [IN_NEWSROOM]).length, 0)
  })

  it('does not while anybody in the newsroom has it, whoever left with it', () => {
    let people = [outside('2026-06-30'), IN_NEWSROOM, outside(null)]
    assert.deepEqual(proposes(['2026-12-01T09:00:00Z'], { people }), [false])
  })

  it('does from the day after the one they left on, by the clock in Prague', () => {
    let moments = ['2026-06-29T10:00:00Z', '2026-06-30T21:59:59Z', '2026-06-30T22:00:00Z']
    assert.deepEqual(proposes(moments, { people: [outside('2026-06-30')] }), [false, false, true])
  })

  it('does whenever it came where nobody knows the day they left on', () => {
    assert.deepEqual(proposes(['2026-01-01T09:00:00Z'], { people: [outside(null)] }), [true])
  })

  it('goes by the last known day where more people left with the address', () => {
    let people = [outside('2026-06-30'), outside(null), outside('2025-06-30')]
    let moments = ['2026-01-01T09:00:00Z', '2026-07-02T09:00:00Z']
    assert.deepEqual(proposes(moments, { people }), [false, true])
  })

  it('does not once an editor dismissed that kind, whatever comes later', () => {
    let dismissals = [decided('dismissal', '2026-12-03T09:00:00Z')]
    let moments = ['2026-12-01T09:00:00Z', '2026-12-09T09:00:00Z']
    assert.deepEqual(proposes(moments, { dismissals }), [false, false])
    assert.equal(waitingOf([sent('2026-12-09T09:00:00Z', 'artworks')], dismissals, []).length, 1)
  })

  it('does over a dismissal from before they left, which was about something else', () => {
    let people = [outside('2026-06-30')]
    let moments = ['2026-12-09T09:00:00Z']
    let before = [decided('dismissal', '2026-06-30T10:00:00Z')]
    let after = [decided('dismissal', '2026-07-01T10:00:00Z')]
    assert.deepEqual(proposes(moments, { dismissals: before, people }), [true])
    assert.deepEqual(proposes(moments, { dismissals: after, people }), [false])
  })

  it('does after an erasure, for what was sent later alone', () => {
    let dismissals = [decided('erasure', '2026-12-03T09:00:00Z')]
    let moments = ['2026-12-01T09:00:00Z', '2026-12-03T09:00:00Z', '2026-12-03T09:00:01Z']
    assert.deepEqual(proposes(moments, { dismissals }), [false, false, true])
    let both = [...dismissals, decided('dismissal', '2026-12-05T09:00:00Z')]
    assert.deepEqual(proposes(['2026-12-04T09:00:00Z'], { dismissals: both }), [false])
  })
})

describe('the number of proposals', () => {
  it('is the number of addresses', () => {
    let senders = [
      sent('2026-12-01T09:00:00Z'),
      sent('2026-12-02T09:00:00Z', 'artworks', 'ANNA@external.test'),
      sent('2026-12-02T09:00:00Z', 'article', 'petr@external.test'),
      sent('2026-12-02T09:00:00Z', 'article', 'eva@external.test'),
    ]
    let people = [{ ...IN_NEWSROOM, emails: ['eva@external.test'] }]
    assert.equal(countSuggestions({ dismissals: [], people, senders }), 2)
  })

  it('reaches twelve calendar months back', () => {
    let since = suggestedSince(instant('2028-02-29T10:00:00Z'))
    assert.equal(since.toString(), '2027-02-28T10:00:00Z')
  })
})

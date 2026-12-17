import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'
import { describe, it } from 'remix/test'

import type { Availability } from '../calendar/free-busy.server.ts'
import type { Meeting, MeetingInvitee } from '../data/meetings.server.ts'
import {
  choicesByCalendar,
  type Estimates,
  estimatedSlots,
  isEstimated,
  slotPeriod,
} from './estimate.ts'
import { type Overview, overviewFor } from './votes.ts'

const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const KAREL = 'karel.cerny@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'

/* Before both dates, and an hour into the first. */
const BEFORE = Temporal.Instant.from('2026-11-25T09:00:00Z')
const BEGUN = Temporal.Instant.from('2026-12-01T18:00:00Z')

function invitee(
  id: string,
  email: string,
  name: string,
  votedAt: Temporal.Instant | null = null,
): MeetingInvitee {
  return {
    arrivedVia: 'invitation',
    email,
    id,
    kind: email.endsWith('@external.test') ? 'guest' : 'domain',
    name,
    promptDismissedAt: null,
    viaGroup: null,
    votedAt,
  }
}

/** Jakub has voted at the first date only, Eva and Karel have not, and neither has the guest. */
function meeting(overrides: Partial<Meeting> = {}): Meeting {
  return {
    areVotesVisible: true,
    cancelledAt: null,
    confirmedEvent: null,
    createdAt: BEFORE,
    deadline: Temporal.PlainDate.from('2026-11-27'),
    deletedEvent: null,
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    isAbandoned: false,
    invitees: [
      invitee('1', JAKUB, 'Jakub Novák', BEFORE),
      invitee('2', EVA, 'Eva Králová'),
      invitee('3', KAREL, 'Karel Černý'),
      invitee('4', GUEST, 'Ondra Černý'),
    ],
    key: 'abc',
    openLink: null,
    organiser: JAKUB,
    place: '',
    slots: [
      { id: '10', startsAt: Temporal.PlainDateTime.from('2026-12-01T18:00') },
      { id: '11', startsAt: Temporal.PlainDateTime.from('2026-12-02T18:00') },
    ],
    state: 'voting',
    title: 'Redakční rada · prosinec',
    votes: [{ inviteeId: '1', slotId: '10', value: 'yes' }],
    ...overrides,
  }
}

function estimates(said: [string, Availability, Availability][], silent: string[] = []): Estimates {
  return {
    said: new Map(
      said.map(([id, first, second]) => [
        id,
        new Map([
          ['10', first],
          ['11', second],
        ]),
      ]),
    ),
    silent: new Set(silent),
  }
}

const SAID = estimates([
  ['2', 'free', 'busy'],
  ['3', 'unknown', 'unknown'],
])

function tableOf(overview: Overview): Extract<Overview, { kind: 'table' }> {
  if (overview.kind !== 'table') throw new Error('The votes are hidden.')
  return overview
}

/** The cells of every row and its note, as `viewer` sees them, with the tied spaces as plain ones. */
function rowsFor(
  shown: Meeting,
  viewer: string | null,
  said: Estimates | null,
  at = BEFORE,
): [string, ...string[]][] {
  return tableOf(overviewFor(shown, viewer, 'Jakub Novák', at, said)).rows.map((row) => [
    row.note.replaceAll(NBSP, ' '),
    ...row.cells.map((cell) => cell.label),
  ])
}

describe('the estimate in place of a vote (13a)', () => {
  it('stands for a member without a vote, and is nevíme for a guest and a silent calendar', () => {
    assert.deepEqual(rowsFor(meeting(), JAKUB, SAID), [
      ['vy · organizátor', 'Můžu', 'bez hlasu'],
      ['bez hlasu · odhad', 'volno', 'obsazeno'],
      ['bez hlasu', 'nevíme', 'nevíme'],
      ['bez účtu · bez hlasu', 'nevíme', 'nevíme'],
    ])
  })

  it('says of the viewer’s own row only that the vote is not sent', () => {
    assert.deepEqual(rowsFor(meeting(), EVA, SAID)[1], [
      'vy · hlas zatím neodeslán',
      'volno',
      'obsazeno',
    ])
  })

  it('is bez hlasu for everybody when the viewer may see no estimate', () => {
    for (let viewer of [GUEST, null]) {
      let labels = rowsFor(meeting(), viewer, null).flat().join(' ')
      assert.doesNotMatch(labels, /volno|obsazeno|nevíme|odhad/)
    }
  })

  it('ends with the vote, also at a date added since and for a guest who voted', () => {
    let voted = meeting({
      invitees: [invitee('2', EVA, 'Eva Králová', BEFORE), invitee('4', GUEST, 'Ondra', BEFORE)],
      votes: [],
    })
    assert.deepEqual(rowsFor(voted, JAKUB, SAID), [
      ['', 'bez hlasu', 'bez hlasu'],
      ['bez účtu', 'bez hlasu', 'bez hlasu'],
    ])
    assert.equal(
      tableOf(overviewFor(voted, JAKUB, 'Jakub Novák', BEFORE, SAID)).hasEstimates,
      false,
    )
  })

  it('counts nothing: the totals and the leading date are the same with it and without', () => {
    let without = tableOf(overviewFor(meeting(), JAKUB, 'Jakub Novák', BEFORE, null))
    let withIt = tableOf(overviewFor(meeting(), JAKUB, 'Jakub Novák', BEFORE, SAID))
    assert.deepEqual(withIt.columns, without.columns)
    assert.equal(withIt.voted, without.voted)
    assert.equal(withIt.hasEstimates, true)
    assert.equal(without.hasEstimates, false)
  })

  it('stands at dates ahead only', () => {
    assert.deepEqual(rowsFor(meeting({ state: 'pick' }), JAKUB, SAID, BEGUN)[1], [
      'bez hlasu · odhad',
      'bez hlasu',
      'obsazeno',
    ])
  })

  it('stands while the meeting votes or waits for its date, and in no later state', () => {
    for (let state of ['voting', 'pick'] as const) {
      assert.equal(estimatedSlots(meeting({ state }), BEFORE).length, 2)
    }
    for (let state of ['confirmed', 'past', 'cancelled'] as const) {
      assert.deepEqual(estimatedSlots(meeting({ state }), BEFORE), [])
      let later = tableOf(overviewFor(meeting({ state }), JAKUB, 'Jakub Novák', BEFORE, SAID))
      assert.equal(later.hasEstimates, false)
      assert.deepEqual(
        later.rows[1]?.cells.map((cell) => cell.label),
        ['bez hlasu', 'bez hlasu'],
      )
    }
  })
})

describe('the sentence that a calendar does not answer (13j)', () => {
  let isSilent = (said: Estimates | null, at = BEFORE, shown = meeting()) =>
    tableOf(overviewFor(shown, JAKUB, 'Jakub Novák', at, said)).isCalendarSilent

  it('stands while somebody’s nevíme comes from a calendar that did not answer', () => {
    assert.equal(isSilent(SAID), false)
    assert.equal(isSilent(null), false)
    assert.equal(
      isSilent(
        estimates(
          [
            ['2', 'free', 'busy'],
            ['3', 'free', 'unknown'],
          ],
          ['3'],
        ),
      ),
      true,
    )
  })

  it('does not stand for dates nobody sees an estimate at', () => {
    // Only the first date is unknown, and it has begun.
    assert.equal(isSilent(estimates([['2', 'unknown', 'free']], ['2']), BEGUN), false)
    assert.equal(
      isSilent(
        estimates([['2', 'unknown', 'unknown']], ['2']),
        BEFORE,
        meeting({ state: 'confirmed' }),
      ),
      false,
    )
  })
})

describe('choicesByCalendar', () => {
  it('chooses Můžu where free and Nemůžu where busy, and nothing where not known', () => {
    assert.deepEqual(
      choicesByCalendar(
        new Map([
          ['10', 'free'],
          ['11', 'busy'],
          ['12', 'unknown'],
        ]),
      ),
      [
        { slotId: '10', value: 'yes' },
        { slotId: '11', value: 'no' },
      ],
    )
  })
})

describe('isEstimated', () => {
  it('is a member on the domain who has sent no vote', () => {
    assert.equal(isEstimated(invitee('1', EVA, 'Eva Králová')), true)
    assert.equal(isEstimated(invitee('1', EVA, 'Eva Králová', BEFORE)), false)
    assert.equal(isEstimated(invitee('1', GUEST, 'Ondra Černý')), false)
  })
})

describe('slotPeriod', () => {
  it('takes the time from the Prague wall clock, over a clock change too', () => {
    let { end, start } = slotPeriod(Temporal.PlainDateTime.from('2027-03-28T01:00'), 120)
    assert.equal(start.toString(), '2027-03-28T00:00:00Z')
    assert.equal(end.toString(), '2027-03-28T01:00:00Z')
  })
})

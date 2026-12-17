import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import type { Meeting, MeetingInvitee, Vote } from '../data/meetings.server.ts'
import {
  czechList,
  isTieBroken,
  leadingSlots,
  meetingStatusFor,
  CHOSEN_LABELS,
  overviewFor,
  ownVoteParts,
  UNNAMED_GUEST,
  readBallot,
  type OverviewColumn,
  type SlotTotals,
  withoutVote,
} from './votes.ts'

const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const GUEST = 'ondra.cerny@external.test'
const KAREL = 'karel.cerny@vednemesicnik.test'
const AT = Temporal.Instant.from('2026-12-01T20:00:00Z')
/* Before any of the fixtures' dates begins. */
const BEFORE = Temporal.Instant.from('2026-11-25T09:00:00Z')

function invitee(
  id: string,
  email: string,
  overrides: Partial<MeetingInvitee> = {},
): MeetingInvitee {
  return {
    arrivedVia: 'invitation',
    email,
    id,
    kind: email.endsWith('@external.test') ? 'guest' : 'domain',
    name: null,
    promptDismissedAt: null,
    viaGroup: null,
    votedAt: null,
    ...overrides,
  }
}

function meeting(overrides: Partial<Meeting> = {}): Meeting {
  return {
    areVotesVisible: true,
    cancelledAt: null,
    confirmedEvent: null,
    createdAt: AT,
    deadline: Temporal.PlainDate.from('2026-11-27'),
    deletedEvent: null,
    description: '',
    durationMinutes: 90,
    hasMeet: false,
    isAbandoned: false,
    invitees: [
      invitee('1', JAKUB, { name: 'Jakub Novák' }),
      invitee('2', EVA, { name: 'Eva Králová' }),
      invitee('3', GUEST),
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
    votes: [],
    ...overrides,
  }
}

function totals(slotId: string, yes: number, no: number, maybe: number): SlotTotals {
  return { maybe, no, slotId, yes }
}

describe('readBallot', () => {
  it('takes one choice for every date, or names the dates without one', () => {
    let form = new FormData()
    form.set('slot-10', 'yes')
    form.set('slot-11', 'perhaps')
    let ballot = readBallot(form, ['10', '11'])
    assert.equal(ballot.ok, false)
    if (ballot.ok) return
    assert.deepEqual([...ballot.missing], ['11'])
    assert.deepEqual([...ballot.choices], [['10', 'yes']])

    form.set('slot-11', 'maybe')
    assert.deepEqual(readBallot(form, ['10', '11']), {
      choices: new Map([
        ['10', 'yes'],
        ['11', 'maybe'],
      ]),
      ok: true,
    })
  })
})

describe('leadingSlots', () => {
  it('marks the most Můžu', () => {
    assert.deepEqual([...leadingSlots([totals('1', 3, 0, 0), totals('2', 4, 5, 0)])], ['2'])
  })

  it('breaks a tie by fewer Nemůžu, then by more Když to bude nutné', () => {
    assert.deepEqual([...leadingSlots([totals('1', 3, 2, 0), totals('2', 3, 1, 0)])], ['2'])
    assert.deepEqual([...leadingSlots([totals('1', 3, 1, 2), totals('2', 3, 1, 1)])], ['1'])
  })

  it('marks every date still equal', () => {
    assert.deepEqual(
      [...leadingSlots([totals('1', 2, 1, 1), totals('2', 1, 0, 0), totals('3', 2, 1, 1)])],
      ['1', '3'],
    )
  })

  it('marks nothing while no date has a single Můžu', () => {
    assert.deepEqual([...leadingSlots([totals('1', 0, 2, 1), totals('2', 0, 0, 0)])], [])
    assert.deepEqual([...leadingSlots([])], [])
  })
})

describe('meetingStatusFor', () => {
  it('waits for an invitee’s vote and runs once it is sent', () => {
    assert.deepEqual(meetingStatusFor(meeting(), EVA), {
      detail: 'do pátku 27. listopadu včetně',
      label: 'Čeká na váš hlas',
      tone: 'waiting',
    })
    let voted = meeting({
      invitees: [invitee('1', JAKUB), invitee('2', EVA, { votedAt: AT })],
      votes: [
        { inviteeId: '2', slotId: '10', value: 'yes' },
        { inviteeId: '2', slotId: '11', value: 'no' },
      ],
    })
    assert.equal(meetingStatusFor(voted, EVA).label, 'Hlasuje se')
  })

  it('shows the organiser Hlasuje se before their own vote', () => {
    assert.deepEqual(meetingStatusFor(meeting(), JAKUB), {
      detail: 'do pátku 27. listopadu včetně',
      label: 'Hlasuje se',
      tone: 'running',
    })
  })

  it('waits again for a date added after the vote (`13f`)', () => {
    let votes: Vote[] = [{ inviteeId: '2', slotId: '10', value: 'yes' }]
    let one = meeting({
      invitees: [invitee('1', JAKUB), invitee('2', EVA, { votedAt: AT })],
      votes,
    })
    assert.equal(
      meetingStatusFor(one, EVA).detail,
      'u\u00a0nového termínu, do pátku 27. listopadu včetně',
    )

    let two = meeting({
      invitees: [invitee('1', JAKUB), invitee('2', EVA, { votedAt: AT })],
      slots: [
        ...one.slots,
        { id: '12', startsAt: Temporal.PlainDateTime.from('2026-12-08T18:00') },
      ],
      votes,
    })
    assert.equal(
      meetingStatusFor(two, EVA).detail,
      'u\u00a0nových termínů, do pátku 27. listopadu včetně',
    )
  })

  it('names the later states as `product.md` does', () => {
    assert.equal(meetingStatusFor(meeting({ state: 'pick' }), JAKUB).label, 'Vyberte termín')
    assert.equal(
      meetingStatusFor(meeting({ state: 'pick' }), JAKUB).detail,
      'hlasování skončilo 27. 11. 2026',
    )
    assert.equal(meetingStatusFor(meeting({ state: 'pick' }), EVA).label, 'Hlasování skončilo')
    assert.equal(meetingStatusFor(meeting({ state: 'pick' }), EVA).detail, '27. 11. 2026')
    assert.equal(meetingStatusFor(meeting({ state: 'confirmed' }), EVA).tone, 'done')
    assert.deepEqual(meetingStatusFor(meeting({ cancelledAt: AT, state: 'cancelled' }), EVA), {
      detail: '1. 12. 2026',
      label: 'Zrušeno',
      tone: 'neutral',
    })
  })
})

describe('overviewFor', () => {
  let voted = meeting({
    invitees: [
      invitee('1', JAKUB, { votedAt: AT }),
      invitee('2', EVA, { name: 'Eva Králová' }),
      invitee('3', GUEST),
    ],
    votes: [
      { inviteeId: '1', slotId: '10', value: 'yes' },
      { inviteeId: '1', slotId: '11', value: 'maybe' },
    ],
  })

  it('gives every row its cells and its note, and counts who voted', () => {
    let overview = overviewFor(voted, EVA, 'Jakub Novák', BEFORE, null)
    assert.equal(overview.kind, 'table')
    if (overview.kind !== 'table') return
    assert.equal(overview.voted, 1)
    assert.equal(overview.invited, 3)
    assert.deepEqual(
      overview.rows.map((row) => [row.name, row.note, row.cells.map((cell) => cell.label)]),
      [
        ['Jakub Novák', 'organizátor', ['Můžu', 'Když to bude nutné']],
        ['Eva Králová', 'vy · hlas zatím neodeslán', ['bez hlasu', 'bez hlasu']],
        [UNNAMED_GUEST, 'bez hlasu', ['bez hlasu', 'bez hlasu']],
      ],
    )
    assert.deepEqual(
      overview.columns.map((column) => column.isLeading),
      [true, false],
    )
  })

  it('puts who came through the open link last, marked so for the organiser alone (17h)', () => {
    let linked = meeting({
      invitees: [
        invitee('1', JAKUB, { name: 'Jakub Novák' }),
        invitee('4', KAREL, { arrivedVia: 'open-link', name: 'Karel Černý' }),
        invitee('2', EVA, { name: 'Eva Králová' }),
        invitee('5', GUEST, { arrivedVia: 'open-link', name: 'Ondra Černý', votedAt: AT }),
      ],
    })
    let organisers = overviewFor(linked, JAKUB, 'Jakub Novák', BEFORE, null)
    assert.equal(organisers.kind, 'table')
    if (organisers.kind !== 'table') return
    assert.deepEqual(
      organisers.rows.map((row) => [row.name, row.note]),
      [
        ['Jakub Novák', 'vy · organizátor · hlas zatím neodeslán'],
        ['Eva Králová', 'bez hlasu'],
        ['Karel Černý', 'přes odkaz · bez hlasu'],
        ['Ondra Černý', 'bez účtu · přes odkaz'],
      ],
    )
    let evas = overviewFor(linked, EVA, 'Jakub Novák', BEFORE, null)
    assert.equal(
      evas.kind === 'table' && evas.rows.some((row) => /přes odkaz/.test(row.note)),
      false,
    )
  })

  it('shows a guest’s address to the organiser and to the guest alone', () => {
    let rowsFor = (viewer: string) => {
      let overview = overviewFor(voted, viewer, 'Jakub Novák', BEFORE, null)
      return overview.kind === 'table'
        ? overview.rows.map((row) => [row.name, row.isAddress, row.note])
        : []
    }
    assert.deepEqual(rowsFor(JAKUB)[1], ['Eva Králová', false, 'bez hlasu'])
    assert.deepEqual(rowsFor(JAKUB)[2], [GUEST, true, 'bez účtu · bez hlasu'])
    assert.deepEqual(rowsFor(GUEST)[2], [GUEST, true, 'vy · bez účtu · hlas zatím neodeslán'])
    assert.deepEqual(rowsFor(KAREL)[2], [UNNAMED_GUEST, false, 'bez hlasu'])
  })

  it('awaits no vote of the viewer once the meeting is cancelled (14v)', () => {
    let cancelled: Meeting = { ...voted, cancelledAt: BEFORE, state: 'cancelled' }
    let overview = overviewFor(cancelled, GUEST, 'Jakub Novák', BEFORE, null)
    assert.equal(overview.kind === 'table' && overview.rows[2]?.note, 'vy · bez účtu · bez hlasu')
  })

  it('shows a visitor a guest without a name as _Host_, and a member by their address', () => {
    let visitors = overviewFor(voted, null, 'Jakub Novák', BEFORE, null)
    assert.equal(visitors.kind, 'table')
    if (visitors.kind !== 'table') return
    assert.deepEqual(
      visitors.rows.map((row) => [row.name, row.note]),
      [
        ['Jakub Novák', 'organizátor'],
        ['Eva Králová', 'bez hlasu'],
        [UNNAMED_GUEST, 'bez hlasu'],
      ],
    )
    let unnamedMember = meeting({ invitees: [invitee('1', JAKUB), invitee('2', EVA)] })
    let rows = overviewFor(unnamedMember, null, 'Jakub Novák', BEFORE, null)
    assert.equal(rows.kind === 'table' && rows.rows[1]?.name, EVA)
  })

  it('gives nobody but the organiser a vote when the votes are hidden', () => {
    let hidden = { ...voted, areVotesVisible: false }
    assert.deepEqual(overviewFor(hidden, EVA, 'Jakub Novák', BEFORE, null), { kind: 'hidden' })
    let organisers = overviewFor(hidden, JAKUB, 'Jakub Novák', BEFORE, null)
    assert.equal(organisers.kind, 'table')
    assert.equal(organisers.kind === 'table' && organisers.isOnlyOrganiserSees, true)
  })
})

describe('the overview of a meeting choosing or confirmed (14b, 14e)', () => {
  let votes: Meeting['votes'] = [
    { inviteeId: '1', slotId: '10', value: 'yes' },
    { inviteeId: '2', slotId: '10', value: 'yes' },
    { inviteeId: '1', slotId: '11', value: 'yes' },
  ]

  it('leads only among the dates that have not begun, and says so when that changed the lead', () => {
    /* 21:00 in Prague on 1 December: the first date has begun. */
    let overview = overviewFor(meeting({ state: 'pick', votes }), JAKUB, 'Jakub Novák', AT, null)
    assert.equal(overview.kind, 'table')
    if (overview.kind !== 'table') return
    assert.deepEqual(
      overview.columns.map((column) => [column.hasBegun, column.isLeading]),
      [
        [true, false],
        [false, true],
      ],
    )
    assert.equal(overview.isBegunSkipped, true)

    let before = overviewFor(meeting({ state: 'pick', votes }), JAKUB, 'Jakub Novák', BEFORE, null)
    assert.equal(before.kind === 'table' && before.isBegunSkipped, false)
  })

  it('leads to no date of a cancelled meeting, and marks only the one it had (14v)', () => {
    let marks = (cancelled: Meeting) => {
      let overview = overviewFor(cancelled, JAKUB, 'Jakub Novák', AT, null)
      if (overview.kind !== 'table') return assert.fail('a table')
      assert.equal(overview.isBegunSkipped, false)
      return overview.columns.map((column) => [column.isLeading, column.chosenLabel])
    }
    assert.deepEqual(marks(meeting({ cancelledAt: AT, state: 'cancelled', votes })), [
      [false, null],
      [false, null],
    ])
    let deletedEvent = {
      deletedAt: BEFORE,
      endsAt: Temporal.PlainDateTime.from('2026-12-02T19:30'),
      slotId: '11',
      startsAt: Temporal.PlainDateTime.from('2026-12-02T18:00'),
    }
    assert.deepEqual(marks(meeting({ cancelledAt: AT, deletedEvent, state: 'cancelled', votes })), [
      [false, null],
      [false, CHOSEN_LABELS.moved],
    ])
  })

  it('tints the confirmed date in place of the leading one, as moved once moved', () => {
    let confirmedEvent = {
      calendar: { id: 'c', name: 'Schůzky spolku' },
      cancelAttempt: null,
      confirmedAt: BEFORE,
      endsAt: Temporal.PlainDateTime.from('2026-12-02T19:30'),
      etag: '"1"',
      eventId: 'e',
      hasMeet: false,
      htmlLink: null,
      isMoved: false,
      meetLink: null,
      slotId: '11',
      startsAt: Temporal.PlainDateTime.from('2026-12-02T18:00'),
    }
    let confirmed = meeting({ confirmedEvent, state: 'confirmed', votes })
    let overview = overviewFor(confirmed, EVA, 'Jakub Novák', BEFORE, null)
    if (overview.kind !== 'table') return assert.fail('a table')
    assert.deepEqual(
      overview.columns.map((column) => [column.isLeading, column.chosenLabel]),
      [
        [false, null],
        [false, CHOSEN_LABELS.chosen],
      ],
    )
    let moved = meeting({
      confirmedEvent: { ...confirmedEvent, isMoved: true },
      state: 'confirmed',
      votes,
    })
    let movedOverview = overviewFor(moved, EVA, 'Jakub Novák', BEFORE, null)
    if (movedOverview.kind !== 'table') return assert.fail('a table')
    assert.equal(movedOverview.columns[1]!.chosenLabel, CHOSEN_LABELS.moved)
  })
})

describe('the organiser’s lines under the overview (14a)', () => {
  function column(yes: number, no: number, maybe: number, isLeading: boolean): OverviewColumn {
    let startsAt = Temporal.PlainDateTime.from('2026-12-08T18:00')
    return {
      chosenLabel: null,
      hasBegun: false,
      isLeading,
      maybe,
      no,
      slotId: String(yes * 100 + no),
      startsAt,
      yes,
    }
  }

  it('says the tie rule only when it decided between dates with as many Můžu', () => {
    assert.equal(isTieBroken([column(4, 1, 0, true), column(4, 2, 0, false)]), true)
    assert.equal(isTieBroken([column(4, 1, 0, true), column(3, 0, 0, false)]), false)
    assert.equal(isTieBroken([column(4, 1, 0, true), column(4, 1, 0, true)]), false)
    assert.equal(isTieBroken([column(0, 1, 0, false), column(0, 2, 0, false)]), false)
    /* A begun date with as many Můžu lost by having begun, not by the tie rule. */
    let begun = { ...column(4, 0, 0, false), hasBegun: true }
    assert.equal(isTieBroken([begun, column(4, 1, 0, true), column(1, 0, 0, false)]), false)
  })

  it('lists who has not voted, accounts first, the organiser never', () => {
    let waiting = meeting({
      invitees: [
        invitee('1', JAKUB),
        invitee('2', GUEST, { name: 'Ondřej Černý' }),
        invitee('3', EVA, { name: 'Eva Králová' }),
        invitee('4', KAREL, { votedAt: AT }),
        invitee('5', 'petr.maly@external.test'),
      ],
    })
    assert.deepEqual(withoutVote(waiting), {
      domain: ['Eva Králová'],
      guests: ['Ondřej Černý', 'petr.maly@external.test'],
    })
  })

  it('joins names as Czech does', () => {
    assert.equal(czechList([]), '')
    assert.equal(czechList(['A']), 'A')
    assert.equal(czechList(['A', 'B']), 'A a B')
    assert.equal(czechList(['A', 'B', 'C']), 'A, B a C')
  })
})

describe('ownVoteParts (14a, 13g)', () => {
  it('reads each date by its short day, with the time where two dates share a day', () => {
    let shared = meeting({
      slots: [
        { id: '10', startsAt: Temporal.PlainDateTime.from('2026-12-01T18:00') },
        { id: '11', startsAt: Temporal.PlainDateTime.from('2026-12-01T20:00') },
        { id: '12', startsAt: Temporal.PlainDateTime.from('2026-12-02T18:00') },
      ],
      votes: [
        { inviteeId: '2', slotId: '10', value: 'yes' },
        { inviteeId: '2', slotId: '11', value: 'maybe' },
        { inviteeId: '1', slotId: '12', value: 'no' },
      ],
    })
    assert.deepEqual(ownVoteParts(shared, '2'), [
      { choice: 'Můžu', day: 'út 1. 12. 18:00', isWithoutVote: false },
      { choice: 'Když to bude nutné', day: 'út 1. 12. 20:00', isWithoutVote: false },
      { choice: 'bez hlasu', day: 'st 2. 12.', isWithoutVote: true },
    ])
  })
})

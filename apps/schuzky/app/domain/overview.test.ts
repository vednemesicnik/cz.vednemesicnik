import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'
import { NBSP } from '@vednemesicnik/ui/public/typography.ts'

import type { MeetingSummary } from '../data/meetings.server.ts'
import { dateCount, overviewEntry, portalWaiting, proposedCount, waitingCount } from './overview.ts'

const JAKUB = 'jakub.novak@vednemesicnik.test'
const EVA = 'eva.kralova@vednemesicnik.test'
const AT = Temporal.Instant.from('2026-11-20T10:00:00Z')

function summary(overrides: Partial<MeetingSummary> = {}): MeetingSummary {
  return {
    areVotesVisible: true,
    cancelledAt: null,
    confirmed: null,
    createdAt: AT,
    /* A Friday. */
    deadline: Temporal.PlainDate.from('2026-11-27'),
    hasDeletedEvent: false,
    invited: 9,
    isAbandoned: false,
    key: 'k1',
    lastSlot: Temporal.PlainDateTime.from('2026-12-01T18:00'),
    organiser: JAKUB,
    organiserName: 'Jakub Novák',
    slots: 4,
    slotsWithoutVote: 0,
    state: 'voting',
    title: 'Redakční rada · prosinec',
    voted: 5,
    votedAt: null,
    ...overrides,
  }
}

/** The line as read, with the tied spaces as plain ones. */
function plain(text: string): string {
  return text.replaceAll(NBSP, ' ')
}

describe('overviewEntry', () => {
  it('asks an invitee who has not voted for their vote (11a, 11c)', () => {
    let entry = overviewEntry(summary({ slots: 3 }), EVA)
    assert.equal(entry.group, 'waiting')
    assert.equal(entry.status.label, 'Čeká na váš hlas')
    assert.equal(
      plain(entry.line),
      'Jakub Novák · 3 termíny · hlasujte do pátku 27. listopadu včetně',
    )
    assert.equal(plain(entry.phoneLine), 'Jakub Novák · do pá 27. 11. včetně')
  })

  it('shows the organiser the tally while voting runs (11a, 11c)', () => {
    let entry = overviewEntry(summary(), JAKUB)
    assert.equal(entry.group, 'searching')
    assert.equal(entry.status.label, 'Hlasuje se')
    assert.equal(
      plain(entry.line),
      'Organizujete vy · 4 termíny · hlasovalo 5 z 9 · do pátku 27. listopadu včetně',
    )
    assert.equal(plain(entry.phoneLine), 'Organizujete · hlasovalo 5 z 9 · do pá 27. 11. včetně')
  })

  it('gives the organiser the pick once voting has ended (11a)', () => {
    let entry = overviewEntry(summary({ invited: 6, state: 'pick' }), JAKUB)
    assert.equal(entry.group, 'waiting')
    assert.equal(entry.status.label, 'Vyberte termín')
    assert.equal(
      plain(entry.line),
      'Organizujete vy · hlasovalo 5 z 6 · hlasování skončilo 27. 11. 2026',
    )
    assert.equal(plain(entry.phoneLine), 'Organizujete · hlasovalo 5 z 6')
  })

  it('tells an invitee who voted that it was sent (11a)', () => {
    let entry = overviewEntry(summary({ invited: 31, slots: 6, voted: 14, votedAt: AT }), EVA)
    assert.equal(entry.group, 'searching')
    assert.equal(
      plain(entry.line),
      'Jakub Novák · 6 termínů · hlasovalo 14 z 31 · váš hlas je odeslaný',
    )
    assert.equal(plain(entry.phoneLine), 'Jakub Novák · hlasovalo 14 z 31')
  })

  it('leaves the tally out for an invitee while the votes are hidden, the deadline in its place on a phone (11f)', () => {
    let entry = overviewEntry(
      summary({
        areVotesVisible: false,
        deadline: Temporal.PlainDate.from('2026-11-30'),
        slots: 3,
        votedAt: AT,
      }),
      EVA,
    )
    assert.equal(plain(entry.line), 'Jakub Novák · 3 termíny · váš hlas je odeslaný')
    assert.equal(plain(entry.phoneLine), 'Jakub Novák · do po 30. 11. včetně')
    assert.match(
      plain(overviewEntry(summary({ areVotesVisible: false }), JAKUB).line),
      /hlasovalo 5 z 9/,
    )
  })

  it('asks again for a date added after the vote, without the tally (13f, 11f)', () => {
    let one = overviewEntry(summary({ slots: 5, slotsWithoutVote: 1, votedAt: AT }), EVA)
    assert.equal(one.group, 'waiting')
    assert.equal(one.status.label, 'Čeká na váš hlas')
    assert.equal(
      plain(one.line),
      'Jakub Novák · 5 termínů · hlasujte u nového termínu do pátku 27. listopadu včetně',
    )
    assert.equal(plain(one.phoneLine), 'Jakub Novák · u nového termínu do pá 27. 11. včetně')
    let more = overviewEntry(summary({ slotsWithoutVote: 2, votedAt: AT }), EVA)
    assert.match(plain(more.line), /hlasujte u nových termínů do pátku/)
    assert.equal(plain(more.phoneLine), 'Jakub Novák · u nových termínů do pá 27. 11. včetně')
  })

  it('never breaks the last day of voting on a phone, only before it (11c)', () => {
    let until = 'do pá 27. 11. včetně'.replaceAll(' ', NBSP)
    let organised = overviewEntry(summary(), JAKUB)
    let added = overviewEntry(summary({ slotsWithoutVote: 1, votedAt: AT }), EVA)
    let asked = overviewEntry(summary(), EVA)
    for (let { phoneLine } of [organised, added, asked]) {
      assert.ok(phoneLine.endsWith(` ${until}`), phoneLine)
    }
  })

  it('tells an invitee after the deadline that the organiser picks the date (11f)', () => {
    let entry = overviewEntry(summary({ invited: 12, state: 'pick', voted: 7, votedAt: AT }), EVA)
    assert.equal(entry.group, 'searching')
    assert.equal(entry.status.label, 'Hlasování skončilo')
    assert.equal(plain(entry.line), 'Jakub Novák · hlasovalo 7 z 12 · termín vybírá organizátor')
    assert.equal(plain(entry.phoneLine), 'Jakub Novák · hlasovalo 7 z 12')

    let hidden = overviewEntry(summary({ areVotesVisible: false, state: 'pick' }), EVA)
    assert.equal(plain(hidden.line), 'Jakub Novák · termín vybírá organizátor')
    assert.equal(plain(hidden.phoneLine), 'Jakub Novák · termín vybírá organizátor')
  })

  it('settles a confirmed meeting and archives the past and the cancelled', () => {
    assert.equal(overviewEntry(summary({ state: 'confirmed' }), EVA).group, 'confirmed')
    assert.equal(overviewEntry(summary({ state: 'past' }), EVA).group, 'archive')
    let cancelled = overviewEntry(summary({ state: 'cancelled' }), EVA)
    assert.equal(cancelled.group, 'archive')
    assert.equal(cancelled.status.label, 'Zrušeno')
    assert.equal(plain(cancelled.line), '4 navržené termíny · Jakub Novák')
  })

  it('says why the app cancelled a meeting by itself, and of no other (11d)', () => {
    let abandoned = overviewEntry(summary({ isAbandoned: true, state: 'cancelled' }), EVA)
    assert.equal(
      plain(abandoned.note ?? ''),
      'Do 14 dnů po posledním navrženém termínu nebyl žádný termín potvrzen.',
    )
    assert.equal(overviewEntry(summary({ state: 'cancelled' }), EVA).note, null)
    /* It had a date whose event somebody deleted, so the sentence would not be true. */
    let confirmed = {
      endsAt: Temporal.PlainDateTime.from('2026-11-18T18:00'),
      startsAt: Temporal.PlainDateTime.from('2026-11-18T17:00'),
    }
    let had = overviewEntry(summary({ confirmed, isAbandoned: true, state: 'cancelled' }), EVA)
    assert.equal(had.note, null)
  })

  it('lists a cancelled meeting by the day it was cancelled and the date it had (11d)', () => {
    let confirmed = {
      endsAt: Temporal.PlainDateTime.from('2026-11-18T18:00'),
      startsAt: Temporal.PlainDateTime.from('2026-11-18T17:00'),
    }
    let row = overviewEntry(summary({ cancelledAt: AT, confirmed, state: 'cancelled' }), EVA)
    assert.equal(row.status.detail, '20. 11. 2026')
    assert.equal(plain(row.line), 'středa 18. listopadu, 17:00–18:00 · Jakub Novák')
    assert.equal(plain(row.phoneLine), 'st 18. 11. 17:00–18:00 · Jakub Novák')
  })

  it('carries the confirmed date and the calendar on a confirmed and a past row (11a, 11d)', () => {
    let confirmed = {
      endsAt: Temporal.PlainDateTime.from('2026-11-26T18:00'),
      startsAt: Temporal.PlainDateTime.from('2026-11-26T16:00'),
    }
    let row = overviewEntry(summary({ confirmed, state: 'confirmed' }), EVA)
    assert.equal(
      plain(row.line),
      'čtvrtek 26. listopadu, 16:00–18:00 · Jakub Novák · v kalendáři spolku',
    )
    let own = overviewEntry(summary({ confirmed, state: 'past' }), JAKUB)
    assert.equal(
      plain(own.line),
      'čtvrtek 26. listopadu, 16:00–18:00 · Organizujete vy · v kalendáři spolku',
    )
    assert.equal(plain(row.phoneLine), 'čt 26. 11. 16:00–18:00 · Jakub Novák')
    assert.equal(plain(own.phoneLine), 'čt 26. 11. 16:00–18:00 · Organizujete')
  })

  it('tells the organiser why a meeting is back: its event was deleted (11f)', () => {
    let entry = overviewEntry(
      summary({ hasDeletedEvent: true, invited: 6, state: 'pick', voted: 5 }),
      JAKUB,
    )
    assert.equal(entry.group, 'waiting')
    assert.equal(
      plain(entry.line),
      'Organizujete vy · hlasovalo 5 z 6 · událost smazaná v kalendáři',
    )
    assert.equal(plain(entry.phoneLine), 'Organizujete · událost smazána')
  })
})

describe('the counts', () => {
  it('writes the dates in the right plural', () => {
    assert.deepEqual([0, 1, 2, 4, 5].map(dateCount), [
      '0 termínů',
      '1 termín',
      '2 termíny',
      '4 termíny',
      '5 termínů',
    ])
    assert.deepEqual([1, 3, 7].map(proposedCount), [
      '1 navržený termín',
      '3 navržené termíny',
      '7 navržených termínů',
    ])
  })

  it('counts what waits on the viewer, for the panel', () => {
    let rows = [
      summary({ key: 'a' }),
      summary({ key: 'b', votedAt: AT }),
      summary({ key: 'c', slotsWithoutVote: 2, votedAt: AT }),
      summary({ key: 'd', organiser: EVA, state: 'pick' }),
    ]
    assert.equal(waitingCount(rows, EVA), 3)
    assert.equal(waitingCount([], EVA), 0)
  })
})

describe("Portál's card", () => {
  it('counts what the panel counts, by the nearest last day of voting', () => {
    let rows = [
      /* A vote missing, by 27 Nov. */
      summary({ key: 'a' }),
      /* A vote missing on a date added since, by 25 Nov. */
      summary({
        deadline: Temporal.PlainDate.from('2026-11-25'),
        key: 'b',
        slotsWithoutVote: 1,
        votedAt: AT,
      }),
      /* Voting ended: Eva, its organiser, picks the date; no deadline. */
      summary({
        deadline: Temporal.PlainDate.from('2026-11-18'),
        key: 'c',
        organiser: EVA,
        state: 'pick',
      }),
    ]
    let waiting = portalWaiting(rows, EVA)
    assert.equal(waiting.count, 3)
    assert.equal(waiting.dueOn?.toString(), '2026-11-25')
  })

  it('gives no day when only a date to pick waits', () => {
    let waiting = portalWaiting([summary({ organiser: EVA, state: 'pick' })], EVA)
    assert.deepEqual(waiting, { count: 1, dueOn: null })
  })

  it('counts nothing voted, cancelled, past its deadline for an invitee, or confirmed', () => {
    let rows = [
      summary({ key: 'voted', votedAt: AT }),
      summary({ cancelledAt: AT, key: 'cancelled', state: 'cancelled' }),
      /* Past the deadline: Jakub picks the date, Eva has nothing to do. */
      summary({ key: 'pick', state: 'pick' }),
      summary({ key: 'confirmed', state: 'confirmed' }),
      /* The organiser while voting runs, whether or not they voted. */
      summary({ key: 'own', organiser: EVA }),
    ]
    assert.deepEqual(portalWaiting(rows, EVA), { count: 0, dueOn: null })
    assert.deepEqual(portalWaiting([], EVA), { count: 0, dueOn: null })
  })
})

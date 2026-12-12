import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import {
  type EditableMeeting,
  type EditFormErrors,
  type EditPlan,
  planEdit,
  readEditForm,
} from './meeting-edit.ts'
import { MESSAGES } from './meeting-form.ts'

/* Tuesday 1 December 2026, 9:00 in Prague. */
const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')

const FIRST = { id: 101, startsAt: Temporal.PlainDateTime.from('2026-12-08T18:00') }
const SECOND = { id: 102, startsAt: Temporal.PlainDateTime.from('2026-12-15T18:00') }

function meeting(overrides: Partial<EditableMeeting> = {}): EditableMeeting {
  return {
    areVotesVisible: true,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: 'Uzávěrka zimního čísla.',
    durationMinutes: 90,
    hasVotes: false,
    place: 'Klubovna',
    slots: [FIRST, SECOND],
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

type Fields = Record<string, string | string[] | null>

/* The form as `drawn` fills it and as it comes back untouched. */
function fieldsOf(drawn: EditableMeeting): Fields {
  let shared: Fields = {
    deadline: drawn.deadline.toString(),
    description: drawn.description,
    drawn_slot: drawn.slots.map((slot) => String(slot.id)),
    drawn_visible: drawn.areVotesVisible ? '1' : null,
    drawn_voted: drawn.hasVotes ? '1' : null,
    place: drawn.place,
    title: drawn.title,
    votes_visible: drawn.areVotesVisible ? 'on' : null,
  }
  if (drawn.hasVotes) return shared
  return {
    ...shared,
    duration: String(drawn.durationMinutes),
    slot_day: drawn.slots.map((slot) => slot.startsAt.toPlainDate().toString()),
    slot_time: drawn.slots.map((slot) =>
      slot.startsAt.toPlainTime().toString({ smallestUnit: 'minute' }),
    ),
  }
}

function edit(
  fields: Fields,
  { current, drawn = current }: { current: EditableMeeting; drawn?: EditableMeeting },
  at = AT,
) {
  let data = new FormData()
  for (let [name, value] of Object.entries({ ...fieldsOf(drawn), ...fields })) {
    if (value === null) continue
    for (let one of Array.isArray(value) ? value : [value]) data.append(name, one)
  }
  return planEdit(current, readEditForm(data), at)
}

function planOf(check: ReturnType<typeof planEdit>): EditPlan {
  if (check.status !== 'planned') throw new Error(`${check.status}: ${JSON.stringify(check)}`)
  return check.plan
}

function errorsOf(check: ReturnType<typeof planEdit>): EditFormErrors {
  if (check.status !== 'refused') throw new Error(check.status)
  return check.errors
}

function starts(plan: EditPlan): string[] {
  return plan.added.map((start) => start.toString({ smallestUnit: 'minute' }))
}

describe('planEdit before the first vote', () => {
  let current = meeting()

  it('changes nothing in the dates when the form comes back untouched', () => {
    let plan = planOf(edit({}, { current }))
    assert.deepEqual([plan.added, plan.removed], [[], []])
    assert.equal(plan.title, current.title)
    assert.equal(plan.durationMinutes, 90)
  })

  it('takes a new text and a new deadline alone', () => {
    let plan = planOf(
      edit({ deadline: '2026-12-04', place: ' Kavárna ', title: 'Porada' }, { current }),
    )
    assert.deepEqual(
      [plan.title, plan.place, plan.deadline.toString(), plan.added, plan.removed],
      ['Porada', 'Kavárna', '2026-12-04', [], []],
    )
  })

  it('replaces a date whose time changed and keeps the row of the other', () => {
    let plan = planOf(edit({ slot_time: ['19:00', '18:00'] }, { current }))
    assert.deepEqual(plan.removed, [FIRST.id])
    assert.deepEqual(starts(plan), ['2026-12-08T19:00'])
  })

  it('replaces every date when the length changed, even one that has begun', () => {
    let begun = { id: 99, startsAt: Temporal.PlainDateTime.from('2026-11-30T18:00') }
    let plan = planOf(
      edit({ duration: '60' }, { current: meeting({ slots: [begun, FIRST, SECOND] }) }),
    )
    assert.deepEqual(plan.removed, [begun.id, FIRST.id, SECOND.id])
    assert.deepEqual(starts(plan), ['2026-11-30T18:00', '2026-12-08T18:00', '2026-12-15T18:00'])
    assert.equal(plan.durationMinutes, 60)
  })

  it('leaves a date stored since the form was drawn', () => {
    let plan = planOf(
      edit(
        { slot_day: ['2026-12-08'], slot_time: ['18:00'] },
        {
          current,
          drawn: meeting({ slots: [FIRST] }),
        },
      ),
    )
    assert.deepEqual([plan.added, plan.removed], [[], []])
  })

  it('refuses each field as a new meeting does', () => {
    assert.equal(errorsOf(edit({ title: ' ' }, { current })).title, MESSAGES.titleMissing)
    assert.equal(
      errorsOf(edit({ duration: 'other', duration_other: '5' }, { current })).duration,
      MESSAGES.durationOther,
    )
    assert.equal(
      errorsOf(edit({ slot_day: ['2026-12-08', '2026-12-08'] }, { current })).slotRows?.[1]
        ?.message,
      MESSAGES.duplicateSlot,
    )
    assert.equal(
      errorsOf(edit({ slot_day: ['2026-11-30', '2026-12-15'] }, { current })).slotRows?.[0]
        ?.message,
      MESSAGES.pastSlot,
    )
    assert.equal(
      errorsOf(edit({ slot_day: [], slot_time: [] }, { current })).slots,
      MESSAGES.noSlot,
    )
    assert.equal(
      errorsOf(edit({ deadline: '2026-12-08' }, { current })).deadline,
      MESSAGES.deadlineAfterFirst(Temporal.PlainDate.from('2026-12-08')),
    )
    assert.equal(
      errorsOf(edit({ deadline: '2026-11-30' }, { current })).deadline,
      MESSAGES.deadlinePast,
    )
  })

  it('shows and hides the votes freely', () => {
    let hidden = meeting({ areVotesVisible: false })
    assert.equal(planOf(edit({ votes_visible: 'on' }, { current: hidden })).areVotesVisible, true)
    assert.equal(planOf(edit({ votes_visible: null }, { current })).areVotesVisible, false)
  })
})

describe('planEdit after the first vote (14f)', () => {
  let current = meeting({ hasVotes: true })

  it('removes the marked dates and adds the new ones, the length left as it is', () => {
    let plan = planOf(
      edit(
        {
          duration: '30',
          remove_slot: String(FIRST.id),
          slot_day: '2026-12-10',
          slot_time: '17:30',
        },
        { current },
      ),
    )
    assert.deepEqual(plan.removed, [FIRST.id])
    assert.deepEqual(starts(plan), ['2026-12-10T17:30'])
    assert.equal(plan.durationMinutes, 90)
  })

  it('points a new date at the time of a removed one to Vrátit', () => {
    let check = edit(
      { remove_slot: String(FIRST.id), slot_day: '2026-12-08', slot_time: '18:00' },
      { current },
    )
    assert.equal(errorsOf(check).slotRows?.[0]?.message, MESSAGES.slotBeingRemoved)
  })

  it('refuses a new date at the time of one that stays', () => {
    let check = edit({ slot_day: '2026-12-15', slot_time: '18:00' }, { current })
    assert.equal(errorsOf(check).slotRows?.[0]?.message, MESSAGES.duplicateSlot)
  })

  it('finds nothing to change when the same form comes again', () => {
    let added = { id: 103, startsAt: Temporal.PlainDateTime.from('2026-12-10T17:30') }
    let plan = planOf(
      edit(
        { remove_slot: String(FIRST.id), slot_day: '2026-12-10', slot_time: '17:30' },
        { current: meeting({ hasVotes: true, slots: [added, SECOND] }), drawn: current },
      ),
    )
    assert.deepEqual([plan.added, plan.removed], [[], []])
  })

  it('ignores an id that is no date of the meeting', () => {
    assert.deepEqual(planOf(edit({ remove_slot: ['999', 'x'] }, { current })).removed, [])
  })

  it('needs one date still to come to remain', () => {
    let begun = { id: 99, startsAt: Temporal.PlainDateTime.from('2026-11-30T18:00') }
    let withBegun = meeting({ hasVotes: true, slots: [begun, FIRST] })
    let check = edit({ remove_slot: String(FIRST.id) }, { current: withBegun })
    assert.equal(errorsOf(check).slots, MESSAGES.noSlotAhead)
    assert.deepEqual(
      planOf(edit({ remove_slot: String(begun.id) }, { current: withBegun })).removed,
      [begun.id],
    )
  })

  it('measures the deadline by the nearest date to come once one has begun', () => {
    let begun = { id: 99, startsAt: Temporal.PlainDateTime.from('2026-11-30T18:00') }
    let check = edit(
      { deadline: '2026-12-09' },
      { current: meeting({ hasVotes: true, slots: [begun, FIRST] }) },
    )
    assert.equal(
      errorsOf(check).deadline,
      MESSAGES.extensionAfterNearest(Temporal.PlainDate.from('2026-12-08')),
    )
  })

  it('hides the votes, and keeps them hidden whatever is sent', () => {
    assert.equal(planOf(edit({ votes_visible: null }, { current })).areVotesVisible, false)
    let hidden = meeting({ areVotesVisible: false, hasVotes: true })
    assert.equal(planOf(edit({}, { current: hidden })).areVotesVisible, false)
    assert.equal(planOf(edit({ votes_visible: 'on' }, { current: hidden })).areVotesVisible, false)
  })
})

describe('planEdit when the locks changed meanwhile', () => {
  let open = meeting()
  let voted = meeting({ hasVotes: true })

  it('refuses a new set of dates or length drawn before the first vote', () => {
    let changes: Fields[] = [
      { slot_time: ['19:00', '18:00'] },
      { slot_day: ['2026-12-08', ''], slot_time: ['18:00', '18:00'] },
      { duration: '60' },
      { duration: 'other', duration_other: '5' },
    ]
    for (let fields of changes) {
      assert.equal(edit(fields, { current: voted, drawn: open }).status, 'locks-changed')
    }
  })

  it('saves what no lock holds', () => {
    let plan = planOf(edit({ title: 'Porada' }, { current: voted, drawn: open }))
    assert.deepEqual([plan.title, plan.added, plan.removed], ['Porada', [], []])
  })

  it('refuses changed dates once the only voter is gone', () => {
    assert.equal(
      edit({ remove_slot: String(FIRST.id) }, { current: open, drawn: voted }).status,
      'locks-changed',
    )
    assert.equal(edit({ title: 'Porada' }, { current: open, drawn: voted }).status, 'planned')
  })

  it('refuses to show again the votes hidden in another tab', () => {
    let hidden = meeting({ areVotesVisible: false, hasVotes: true })
    assert.equal(
      edit({ title: 'Porada' }, { current: hidden, drawn: voted }).status,
      'locks-changed',
    )
    assert.equal(
      edit({ votes_visible: 'on' }, { current: hidden, drawn: open }).status,
      'locks-changed',
    )
    assert.equal(edit({ votes_visible: null }, { current: hidden, drawn: voted }).status, 'planned')
  })
})

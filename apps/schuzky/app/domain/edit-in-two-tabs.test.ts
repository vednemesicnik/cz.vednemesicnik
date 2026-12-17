import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type EditableMeeting,
  type EditFormValues,
  type EditPlan,
  hasRewrittenDate,
  planEdit,
  redrawnForm,
  storedForm,
} from './meeting-edit.ts'
import { MESSAGES } from './meeting-form.ts'
import { hasUnsavedChange } from './unsaved-edit.ts'

/* A form that stands open while another tab saves the same meeting: the organiser's changes are
   saved, and what they left as it was drawn stays as the other tab saved it. */

/* Tuesday 1 December 2026, 9:00 in Prague. */
const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')

const FIRST = { id: '101', startsAt: Temporal.PlainDateTime.from('2026-12-08T18:00') }
const SECOND = { id: '102', startsAt: Temporal.PlainDateTime.from('2026-12-15T18:00') }
const THIRD = { id: '103', startsAt: Temporal.PlainDateTime.from('2026-12-22T18:00') }

function meeting(overrides: Partial<EditableMeeting> = {}): EditableMeeting {
  return {
    areVotesVisible: true,
    deadline: Temporal.PlainDate.from('2026-12-04'),
    description: 'Uzávěrka zimního čísla.\nRozpočet.',
    durationMinutes: 60,
    hasVotes: false,
    place: 'Klubovna',
    slots: [FIRST, SECOND],
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

const DRAWN = meeting()
const [FIRST_ROW, SECOND_ROW] = storedForm(DRAWN).slots as [Row, Row]
type Row = EditFormValues['slots'][number]

/* Another tab changed the length, so every date is a new row. */
const LONGER = meeting({
  durationMinutes: 90,
  slots: [
    { ...FIRST, id: '201' },
    { ...SECOND, id: '202' },
  ],
})

/* Another tab changed everything but the dates. */
const REWRITTEN = meeting({
  areVotesVisible: false,
  deadline: Temporal.PlainDate.from('2026-12-06'),
  description: 'Rozpočet.',
  durationMinutes: 45,
  place: 'Kavárna',
  title: 'Porada',
})

/** The form drawn from `drawn`, sent with `changes`. */
function sent(changes: Partial<EditFormValues> = {}, drawn = DRAWN): EditFormValues {
  return { ...storedForm(drawn), ...changes }
}

function planOf(current: EditableMeeting, form: EditFormValues): EditPlan {
  let check = planEdit(current, form, AT)
  if (check.status !== 'planned') throw new Error(JSON.stringify(check))
  return check.plan
}

/** The starts the meeting has once `plan` is saved. */
function startsAfter(current: EditableMeeting, plan: EditPlan): string[] {
  return [
    ...current.slots.filter((slot) => !plan.removed.includes(slot.id)).map((slot) => slot.startsAt),
    ...plan.added,
  ]
    .sort(Temporal.PlainDateTime.compare)
    .map((start) => start.toString({ smallestUnit: 'minute' }))
}

/** `form` refused over the meeting `current` and drawn again. */
function refused(current: EditableMeeting, form: EditFormValues): EditFormValues {
  return redrawnForm(current, form, {}).values
}

describe('the dates of a form another tab saved under', () => {
  it('lose one removed before the first vote though the length was changed', () => {
    let plan = planOf(LONGER, sent({ slots: [FIRST_ROW] }))
    assert.deepEqual(startsAfter(LONGER, plan), ['2026-12-08T18:00'])
    assert.equal(plan.durationMinutes, 90)
    assert.deepEqual(plan.added, [])
  })

  it('lose it from a form drawn again after a refused save, whenever the length changed', () => {
    let form = sent({ slots: [FIRST_ROW], title: '' })
    for (let seen of [DRAWN, LONGER]) {
      let again = refused(seen, form)
      assert.deepEqual(again.slots, [FIRST_ROW])
      let plan = planOf(LONGER, { ...again, title: 'Porada' })
      assert.deepEqual(startsAfter(LONGER, plan), ['2026-12-08T18:00'])
      assert.equal(plan.durationMinutes, 90)
    }
  })

  it('keep one added there, and the organiser’s own changes beside it', () => {
    let current = { ...LONGER, slots: [...LONGER.slots, THIRD] }
    let form = sent({ slots: [FIRST_ROW, { ...SECOND_ROW, time: '19:00' }] })
    let starts = ['2026-12-08T18:00', '2026-12-15T19:00', '2026-12-22T18:00']
    assert.deepEqual(startsAfter(current, planOf(current, form)), starts)
    let again = refused(current, form)
    assert.equal(again.slots.length, 3)
    assert.deepEqual(startsAfter(current, planOf(current, again)), starts)
  })

  it('do not bring back one removed there, whatever else is changed', () => {
    let current = meeting({ slots: [SECOND] })
    let changes: Partial<EditFormValues>[] = [{ title: 'Porada' }, { duration: '120' }]
    for (let change of changes) {
      assert.deepEqual(startsAfter(current, planOf(current, sent(change))), ['2026-12-15T18:00'])
    }
    assert.deepEqual(refused(current, sent()).slots, [SECOND_ROW])
    /* The other date moved to its time is one the organiser typed. */
    let moved = sent({ slots: [FIRST_ROW, FIRST_ROW] })
    assert.deepEqual(startsAfter(current, planOf(current, moved)), ['2026-12-08T18:00'])
  })

  it('lose one marked Odebrat though its id is new since', () => {
    let voted = meeting({ hasVotes: true })
    let marked = sent({ removedStarts: [SECOND.startsAt] }, voted)
    let again = { ...LONGER, hasVotes: true }
    assert.deepEqual(startsAfter(again, planOf(again, marked)), ['2026-12-08T18:00'])
    /* Nobody has a vote any more: the organiser sees that first. */
    assert.equal(planEdit(LONGER, marked, AT).status, 'locks-changed')
    assert.equal(hasUnsavedChange(LONGER, marked), true)
  })

  it('both stay when each tab gave the same one another time', () => {
    let current = meeting({ slots: [{ ...THIRD, id: '104' }, SECOND] })
    let form = sent({ slots: [{ ...FIRST_ROW, time: '19:00' }, SECOND_ROW] })
    assert.deepEqual(startsAfter(current, planOf(current, form)), [
      '2026-12-08T19:00',
      '2026-12-15T18:00',
      '2026-12-22T18:00',
    ])
  })

  it('are refused when each tab removed the other one', () => {
    let check = planEdit(meeting({ slots: [SECOND] }), sent({ slots: [FIRST_ROW] }), AT)
    assert.ok(check.status === 'refused' && check.errors.slots === MESSAGES.noSlot)
  })

  it('keep a row’s error at its row when a row before it goes', () => {
    let current = meeting({ slots: [SECOND] })
    let form = sent({ slots: [FIRST_ROW, SECOND_ROW, { day: '', time: '18:00' }] })
    let check = planEdit(current, form, AT)
    if (check.status !== 'refused') throw new Error(check.status)
    assert.deepEqual(Object.keys(check.errors.slotRows ?? {}), ['2'])
    let again = redrawnForm(current, form, check.errors)
    assert.deepEqual(Object.keys(again.errors.slotRows ?? {}), ['1'])
  })

  it('count as rewritten only when the organiser gave one another start', () => {
    let voted = meeting({ hasVotes: true, slots: [SECOND, THIRD] })
    assert.equal(hasRewrittenDate(voted, sent({ slots: [FIRST_ROW] })), false)
    let moved = { ...FIRST_ROW, time: '19:00' }
    assert.equal(hasRewrittenDate(voted, sent({ slots: [moved, SECOND_ROW] })), true)
  })
})

describe('the other fields of a form another tab saved under', () => {
  it('stay as they were saved there where the organiser left them', () => {
    let { added, removed, ...values } = planOf(REWRITTEN, sent())
    assert.deepEqual([added, removed], [[], []])
    let { hasVotes: _, slots: __, ...saved } = REWRITTEN
    assert.deepEqual(
      { ...values, deadline: String(values.deadline) },
      {
        ...saved,
        deadline: '2026-12-06',
      },
    )
  })

  it('are each the organiser’s where they changed it, also from a form drawn again', () => {
    let changes: [Partial<EditFormValues>, Partial<EditPlan>][] = [
      [{ title: 'Rada' }, { title: 'Rada' }],
      [{ description: '' }, { description: '' }],
      [{ place: 'Čítárna' }, { place: 'Čítárna' }],
      [{ duration: '120' }, { durationMinutes: 120 }],
      [{ deadline: '2026-12-03' }, { deadline: Temporal.PlainDate.from('2026-12-03') }],
    ]
    let untouched = planOf(REWRITTEN, sent())
    for (let [change, saved] of changes) {
      for (let form of [sent(change), refused(REWRITTEN, sent(change))]) {
        let { added: _, removed: __, ...plan } = planOf(REWRITTEN, form)
        let { added: ___, removed: ____, ...expected } = { ...untouched, ...saved }
        assert.deepEqual(JSON.stringify(plan), JSON.stringify(expected))
      }
    }
    let shown = meeting()
    let hiding = sent({ areVotesVisible: false })
    assert.equal(planOf(shown, hiding).areVotesVisible, false)
    assert.equal(planOf(shown, refused(shown, hiding)).areVotesVisible, false)
  })

  it('show in a form drawn again what the meeting has, so an error speaks of what is there', () => {
    let { deadline, duration, durationOther, place, title } = refused(
      REWRITTEN,
      sent({ title: '' }),
    )
    assert.deepEqual(
      [deadline, duration, durationOther, place, title],
      ['2026-12-06', 'other', '45', 'Kavárna', ''],
    )
  })

  it('save the value first drawn when it is typed back over the one shown since', () => {
    let again = refused(REWRITTEN, sent({ title: '' }))
    assert.equal(planOf(REWRITTEN, { ...again, title: DRAWN.title }).title, DRAWN.title)
  })

  it('are no reason to ask again once the first vote came', () => {
    let voted = { ...LONGER, hasVotes: true }
    let plan = planOf(voted, sent({ title: 'Porada' }))
    assert.deepEqual(
      [plan.title, plan.durationMinutes, plan.added, plan.removed],
      ['Porada', 90, [], []],
    )
  })

  it('leave the votes hidden there, after the first vote as well', () => {
    for (let [wasVoted, hasVotes] of [
      [false, false],
      [true, true],
      [false, true],
    ]) {
      let hidden = meeting({ areVotesVisible: false, hasVotes })
      let form = sent({ title: 'Porada' }, meeting({ hasVotes: wasVoted }))
      assert.equal(planOf(hidden, form).areVotesVisible, false)
    }
  })
})

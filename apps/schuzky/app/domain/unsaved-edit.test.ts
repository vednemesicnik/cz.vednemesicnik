import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import {
  type EditableMeeting,
  type EditFormValues,
  redrawnForm,
  storedForm,
} from './meeting-edit.ts'
import { hasUnsavedChange, unsavedTexts } from './unsaved-edit.ts'

const FIRST = { id: 101, startsAt: Temporal.PlainDateTime.from('2026-12-08T18:00') }
const SECOND = { id: 102, startsAt: Temporal.PlainDateTime.from('2026-12-15T18:00') }
const THIRD = { id: 103, startsAt: Temporal.PlainDateTime.from('2026-12-22T18:00') }

function meeting(overrides: Partial<EditableMeeting> = {}): EditableMeeting {
  return {
    areVotesVisible: true,
    deadline: Temporal.PlainDate.from('2026-12-07'),
    description: 'Uzávěrka zimního čísla.\nRozpočet.',
    durationMinutes: 90,
    hasVotes: false,
    place: 'Klubovna',
    slots: [FIRST, SECOND],
    title: 'Redakční rada · prosinec',
    ...overrides,
  }
}

const OPEN = meeting()
const VOTED = meeting({ hasVotes: true })
const NEW_DATE = { day: '2026-12-10', time: '19:00' }

/** The form drawn from `drawn`, sent with `changes`. */
function sent(drawn: EditableMeeting, changes: Partial<EditFormValues> = {}): EditFormValues {
  return { ...storedForm(drawn), ...changes }
}

describe('what an edit that can be saved no more had typed (14n)', () => {
  it('lists the changed texts and the new dates in time order', () => {
    let slots = [{ day: '2026-12-20', time: '18:00' }, NEW_DATE]
    let unsaved = unsavedTexts(VOTED, sent(VOTED, { place: 'Kavárna', slots, title: 'Porada' }))
    assert.deepEqual(
      [unsaved.title, unsaved.place, unsaved.description],
      ['Porada', 'Kavárna', undefined],
    )
    assert.deepEqual(unsaved.starts.map(String), ['2026-12-10T19:00:00', '2026-12-20T18:00:00'])
  })

  it('has nothing to keep from an untouched form or an emptied text', () => {
    assert.deepEqual(unsavedTexts(OPEN, sent(OPEN, { place: '' })), { starts: [] })
  })

  it('leaves out what another tab has changed since the form was drawn', () => {
    let now = meeting({ slots: [SECOND], title: 'Porada' })
    assert.deepEqual(unsavedTexts(now, sent(OPEN)), { starts: [] })
  })
})

describe('whether an edit that can be saved no more had changed anything (14n)', () => {
  it('finds no change in an untouched form, before the first vote and after it', () => {
    for (let drawn of [OPEN, VOTED, meeting({ areVotesVisible: false, hasVotes: true })]) {
      assert.equal(hasUnsavedChange(drawn, sent(drawn)), false)
    }
    /* A browser sends the line ends of a text its own way. */
    let description = OPEN.description.replace('\n', '\r\n')
    assert.equal(hasUnsavedChange(OPEN, sent(OPEN, { description })), false)
  })

  it('finds a change of each field, an emptied text included', () => {
    let [first, second] = storedForm(OPEN).slots
    let changes: Partial<EditFormValues>[] = [
      { title: 'Porada' },
      { description: '' },
      { place: '' },
      { deadline: '2026-12-06' },
      { deadline: '' },
      { duration: '60' },
      { duration: 'other', durationOther: 'x' },
      { areVotesVisible: false },
      { slots: [first!] },
      { slots: [first!, { ...second!, time: '19:00' }] },
      { slots: [first!, { ...second!, time: '' }] },
      { slots: [first!, second!, NEW_DATE] },
    ]
    for (let change of changes) {
      assert.equal(hasUnsavedChange(OPEN, sent(OPEN, change)), true, JSON.stringify(change))
    }
    for (let change of [{ removedSlots: [FIRST.id] }, { slots: [NEW_DATE] }]) {
      assert.equal(hasUnsavedChange(VOTED, sent(VOTED, change)), true, JSON.stringify(change))
    }
  })

  it('does not take another tab’s changes for the organiser’s', () => {
    let now = meeting({
      areVotesVisible: false,
      deadline: Temporal.PlainDate.from('2026-12-06'),
      description: '',
      durationMinutes: 60,
      place: 'Kavárna',
      slots: [SECOND, THIRD],
      title: 'Porada',
    })
    assert.equal(hasUnsavedChange(now, sent(OPEN)), false)
    assert.equal(hasUnsavedChange(now, sent(OPEN, { place: 'Čítárna' })), true)
    /* The first vote came meanwhile. */
    assert.equal(hasUnsavedChange({ ...now, hasVotes: true }, sent(OPEN)), false)
  })

  it('finds no change in what the meeting has already, as after the same form sent twice', () => {
    let saved = meeting({
      slots: [SECOND, { ...THIRD, startsAt: FIRST.startsAt.add({ hours: 1 }) }],
      title: 'Porada',
    })
    let [first, second] = storedForm(OPEN).slots
    let form = sent(OPEN, { slots: [{ ...first!, time: '19:00' }, second!], title: 'Porada' })
    assert.equal(hasUnsavedChange(saved, form), false)
  })

  it('remembers through a form drawn again what was typed and what was not', () => {
    let now = meeting({ place: 'Kavárna', slots: [FIRST, SECOND, THIRD] })
    let untouched = redrawnForm(now, sent(OPEN), {}, true).values
    assert.equal(hasUnsavedChange(now, untouched), false)
    let typed = redrawnForm(now, sent(OPEN, { title: 'Porada' }), {}, true).values
    assert.equal(hasUnsavedChange(now, typed), true)
  })

  it('does not take the votes another tab hid for a change after the form is drawn again', () => {
    let now = meeting({ areVotesVisible: false })
    assert.equal(hasUnsavedChange(now, redrawnForm(now, sent(OPEN), {}, true).values), false)
    let hidden = sent(OPEN, { areVotesVisible: false })
    assert.equal(hasUnsavedChange(OPEN, redrawnForm(OPEN, hidden, {}, true).values), true)
  })

  it('finds a removed date though another tab has changed the length since', () => {
    let [first] = storedForm(OPEN).slots
    let now = meeting({
      durationMinutes: 60,
      slots: [
        { ...FIRST, id: 201 },
        { ...SECOND, id: 202 },
      ],
    })
    assert.equal(hasUnsavedChange(now, sent(OPEN)), false)
    assert.equal(hasUnsavedChange(now, sent(OPEN, { slots: [first!] })), true)
  })

  it('compares with the length and the dates that a form drawn over other locks shows', () => {
    let unlocked = meeting({ durationMinutes: 60 })
    let again = redrawnForm(unlocked, sent(VOTED), {}, false).values
    assert.equal(hasUnsavedChange(unlocked, again), false)
    assert.equal(hasUnsavedChange(unlocked, { ...again, duration: '90' }), true)
    assert.equal(hasUnsavedChange(meeting({ durationMinutes: 120 }), again), false)

    /* Another tab removed the first date, which the form drawn after it as a line lost. */
    let voted = meeting({ hasVotes: true, slots: [SECOND] })
    let lines = redrawnForm(voted, sent(VOTED), {}, true).values
    let [first] = storedForm(OPEN).slots
    assert.equal(hasUnsavedChange(voted, lines), false)
    assert.equal(hasUnsavedChange(voted, { ...lines, slots: [first!] }), true)
  })
})

import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import {
  characterCount,
  checkAsked,
  checkExtension,
  checkMeetingForm,
  extensionLimit,
  lastExtensionDay,
  MESSAGES,
  type MeetingFormErrors,
  readInvitees,
  votingTomorrow,
  withTypedAsChips,
} from './meeting-form.ts'

/* Tuesday 1 December 2026, 9:00 in Prague. */
const AT = Temporal.Instant.from('2026-12-01T08:00:00Z')
const ORGANISER = 'jakub.novak@vednemesicnik.test'

type Fields = Record<string, string | string[]>

const VALID: Fields = {
  deadline: '2026-12-07',
  duration: '90',
  invitee: ['eva.kralova@vednemesicnik.test', 'ondra.cerny@external.test'],
  slot_day: ['2026-12-08', '2026-12-15'],
  slot_time: ['18:00', '18:00'],
  submission: 'abcdefghijklmnopqrstuv',
  title: 'Redakční rada · prosinec',
  votes_visible: 'on',
}

function form(fields: Fields): FormData {
  let data = new FormData()
  for (let [name, value] of Object.entries(fields)) {
    for (let one of Array.isArray(value) ? value : [value]) data.append(name, one)
  }
  return data
}

function errorsOf(fields: Fields): MeetingFormErrors {
  let check = checkMeetingForm(form({ ...VALID, ...fields }), ORGANISER, AT)
  return check.ok ? {} : check.errors
}

describe('checkMeetingForm (12a)', () => {
  it('reads a whole form into a meeting', () => {
    let check = checkMeetingForm(form(VALID), ORGANISER, AT)
    assert.ok(check.ok)
    assert.equal(check.draft.title, 'Redakční rada · prosinec')
    assert.equal(check.draft.durationMinutes, 90)
    assert.equal(check.draft.areVotesVisible, true)
    assert.equal(check.draft.hasMeet, false)
    assert.equal(check.draft.deadline.toString(), '2026-12-07')
    assert.deepEqual(
      check.draft.slots.map((slot) => slot.toString({ smallestUnit: 'minute' })),
      ['2026-12-08T18:00', '2026-12-15T18:00'],
    )
    assert.deepEqual(check.draft.people, [
      'eva.kralova@vednemesicnik.test',
      'ondra.cerny@external.test',
    ])
  })

  it('says each of the table’s refusals at its field', () => {
    assert.equal(errorsOf({ title: '  ' }).title, MESSAGES.titleMissing)
    assert.equal(errorsOf({ invitee: [] }).invitees, MESSAGES.noInvitee)
    /* With the open link the organiser alone is enough (`17a`). */
    assert.equal(errorsOf({ invitee: [], open_link: 'on' }).invitees, undefined)
    assert.equal(errorsOf({ slot_day: [], slot_time: [] }).slots, MESSAGES.noSlot)
    assert.deepEqual(errorsOf({ slot_day: ['2026-11-30', '2026-12-08'] }).slotRows?.[0], {
      field: 'day',
      message: MESSAGES.pastSlot,
    })
    assert.deepEqual(errorsOf({ slot_day: ['2026-12-08', '2026-12-08'] }).slotRows?.[1], {
      field: 'day',
      message: MESSAGES.duplicateSlot,
    })
    assert.equal(
      errorsOf({ deadline: '2026-12-08' }).deadline?.replaceAll(' ', ' '),
      'Zvolte konec hlasování před prvním termínem (úterý 8. prosince).',
    )
  })

  it('counts the title and the description in characters, as a person counts them', () => {
    assert.equal(characterCount('🙂'), 1)
    assert.equal(errorsOf({ title: 'a'.repeat(120) }).title, undefined)
    assert.equal(errorsOf({ title: 'a'.repeat(121) }).title, MESSAGES.titleLong)
    assert.equal(errorsOf({ title: '🙂'.repeat(120) }).title, undefined)
    assert.equal(errorsOf({ description: 'a'.repeat(1000) }).description, undefined)
    assert.equal(errorsOf({ description: 'a'.repeat(1001) }).description, MESSAGES.descriptionLong)
    // A textarea sends every line break as CRLF; a person counts one.
    assert.equal(errorsOf({ description: 'ab\r\n'.repeat(333) + 'a' }).description, undefined)
  })

  it('keeps a description as plain text with its line breaks, and a title on one line', () => {
    let check = checkMeetingForm(
      form({ ...VALID, description: 'První\r\ndruhý <b>řádek</b>', title: 'Rada\nprosinec' }),
      ORGANISER,
      AT,
    )
    assert.ok(check.ok)
    assert.equal(check.draft.description, 'První\ndruhý <b>řádek</b>')
    assert.equal(check.draft.title, 'Rada prosinec')
  })

  it('counts 60 invitees with the organiser, each address once and lower-cased', () => {
    let fiftyNine = Array.from({ length: 59 }, (_, index) => `host${index}@external.test`)
    assert.equal(errorsOf({ invitee: fiftyNine }).invitees, undefined)
    assert.equal(
      errorsOf({ invitee: [...fiftyNine, 'one-more@external.test'] }).invitees,
      MESSAGES.tooManyInvitees,
    )
    let check = checkMeetingForm(
      form({
        ...VALID,
        invitee: ['Eva.Kralova@Vednemesicnik.test', 'eva.kralova@vednemesicnik.test', ORGANISER],
      }),
      ORGANISER,
      AT,
    )
    assert.ok(check.ok)
    assert.deepEqual(check.draft.people, ['eva.kralova@vednemesicnik.test'])
  })

  it('reads addresses typed without becoming a chip, and refuses one that is not an address', () => {
    let check = checkMeetingForm(
      form({ ...VALID, invitee: [], invitees_typed: 'a@external.test, b@external.test' }),
      ORGANISER,
      AT,
    )
    assert.ok(check.ok)
    assert.deepEqual(check.draft.people, ['a@external.test', 'b@external.test'])
    assert.equal(
      errorsOf({ invitees_typed: 'neni-adresa' }).invitees,
      MESSAGES.invalidAddress('neni-adresa'),
    )
  })

  it('takes a group alone as somebody invited', () => {
    let check = checkMeetingForm(
      form({ ...VALID, group: 'Web@vednemesicnik.test', invitee: [] }),
      ORGANISER,
      AT,
    )
    assert.ok(check.ok)
    assert.deepEqual(check.draft.groups, ['web@vednemesicnik.test'])
  })

  it('takes 0,5 h, and Jiná from 15 to 480 whole minutes', () => {
    let check = checkMeetingForm(form({ ...VALID, duration: '30' }), ORGANISER, AT)
    assert.ok(check.ok)
    assert.equal(check.draft.durationMinutes, 30)
    assert.equal(
      errorsOf({ duration: 'other', duration_other: '20,5' }).duration,
      MESSAGES.durationOther,
    )
    assert.equal(errorsOf({ duration: 'other', duration_other: '15' }).duration, undefined)
    assert.equal(errorsOf({ duration: 'other', duration_other: '480' }).duration, undefined)
    assert.equal(
      errorsOf({ duration: 'other', duration_other: '14' }).duration,
      MESSAGES.durationOther,
    )
    assert.equal(
      errorsOf({ duration: 'other', duration_other: '' }).duration,
      MESSAGES.durationOther,
    )
    assert.equal(errorsOf({ duration: '45' }).duration, MESSAGES.durationOther)
  })

  it('wants a deadline from today on', () => {
    assert.equal(errorsOf({ deadline: '' }).deadline, MESSAGES.deadlineMissing)
    assert.equal(errorsOf({ deadline: '2026-11-30' }).deadline, MESSAGES.deadlinePast)
    assert.equal(errorsOf({ deadline: '2026-12-01' }).deadline, undefined)
  })

  it('stores a time the spring change skips as the time it becomes', () => {
    let check = checkMeetingForm(
      form({ ...VALID, deadline: '2027-03-27', slot_day: ['2027-03-28'], slot_time: ['02:30'] }),
      ORGANISER,
      AT,
    )
    assert.ok(check.ok)
    assert.equal(check.draft.slots[0]?.toString({ smallestUnit: 'minute' }), '2027-03-28T03:30')
  })

  it('wants a day and a time in every row it was given, each missing one at its own field', () => {
    assert.deepEqual(errorsOf({ slot_day: ['2026-12-08'], slot_time: [''] }).slotRows?.[0], {
      field: 'time',
      message: MESSAGES.slotTimeMissing,
    })
    assert.deepEqual(errorsOf({ slot_day: [''], slot_time: ['18:00'] }).slotRows?.[0], {
      field: 'day',
      message: MESSAGES.slotDayMissing,
    })
  })
})

describe('checkExtension (14i)', () => {
  let today = Temporal.PlainDate.from('2026-12-08')
  let slots = ['2026-12-01T18:00', '2026-12-15T18:00', '2026-12-10T18:00'].map((start) => ({
    startsAt: Temporal.PlainDateTime.from(start),
  }))

  it('ends before the nearest date still to come, a past one never counting', () => {
    assert.deepEqual(extensionLimit(slots, today), Temporal.PlainDate.from('2026-12-10'))
    assert.deepEqual(lastExtensionDay(slots, today), Temporal.PlainDate.from('2026-12-09'))
    assert.equal(extensionLimit(slots.slice(0, 1), today), null)
    assert.equal(lastExtensionDay(slots.slice(0, 1), today), null)
  })

  it('offers no extension while a date falls on today', () => {
    let tonight = [...slots, { startsAt: Temporal.PlainDateTime.from('2026-12-08T19:00') }]
    assert.deepEqual(extensionLimit(tonight, today), today)
    assert.equal(lastExtensionDay(tonight, today), null)
    assert.deepEqual(checkExtension('2026-12-08', tonight, today), {
      error: MESSAGES.extensionAfterNearest(today),
      ok: false,
    })
  })

  it('takes today up to the day before that date', () => {
    assert.deepEqual(checkExtension('2026-12-08', slots, today), { deadline: today, ok: true })
    assert.deepEqual(checkExtension(' 2026-12-09 ', slots, today), {
      deadline: Temporal.PlainDate.from('2026-12-09'),
      ok: true,
    })
  })

  it('refuses a missing, past or too late day', () => {
    assert.deepEqual(checkExtension('', slots, today), {
      error: MESSAGES.deadlineMissing,
      ok: false,
    })
    assert.deepEqual(checkExtension('2026-12-07', slots, today), {
      error: MESSAGES.deadlinePast,
      ok: false,
    })
    assert.deepEqual(checkExtension('2026-12-10', slots, today), {
      error: MESSAGES.extensionAfterNearest(Temporal.PlainDate.from('2026-12-10')),
      ok: false,
    })
  })
})

describe('whether voting runs tomorrow', () => {
  let today = Temporal.PlainDate.from('2026-12-01')
  let at = (...days: string[]) =>
    days.map((day) => ({ startsAt: Temporal.PlainDateTime.from(`${day}T18:00`) }))

  it('tells a later end, one that can still be moved, and the last possible day', () => {
    let tomorrow = (deadline: string, ...days: string[]) =>
      votingTomorrow({ deadline: Temporal.PlainDate.from(deadline), slots: at(...days) }, today)
    assert.equal(tomorrow('2026-12-02', '2026-12-08'), 'runs')
    assert.equal(tomorrow('2026-12-01', '2026-12-03'), 'extendable')
    assert.equal(tomorrow('2026-12-01', '2026-12-02'), 'over')
    assert.equal(tomorrow('2026-12-01', '2026-12-02', '2026-12-08'), 'over')
  })
})

describe('the people a form names', () => {
  it('reads chips and typed addresses each once, and only a new meeting leaves its organiser out', () => {
    let values = readInvitees(
      form({
        group: ['WEB@vednemesicnik.test', 'web@vednemesicnik.test'],
        invitees_typed: `${ORGANISER}, ondra.cerny@external.test`,
        invitee: ['Ondra.Cerny@external.test'],
      }),
    )
    assert.deepEqual(checkAsked(values, ORGANISER), {
      error: undefined,
      groups: ['web@vednemesicnik.test'],
      people: ['ondra.cerny@external.test'],
    })
    assert.ok(checkAsked(values).people.includes(ORGANISER))
  })

  it('makes chips of what was typed only when every address is one', () => {
    let typed = (value: string) =>
      withTypedAsChips({ groups: [], invitedTyped: value, invitees: [] })
    assert.deepEqual(typed('ondra.cerny@external.test').invitees, ['ondra.cerny@external.test'])
    assert.equal(
      typed('ondra.cerny@external.test ondra').invitedTyped,
      'ondra.cerny@external.test ondra',
    )
    assert.equal(checkAsked(typed('ondra')).error, MESSAGES.invalidAddress('ondra'))
  })
})

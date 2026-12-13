import type { DetailTexts } from './detail-texts.ts'
import { changedDetails, DRAWN_FIELDS, readDrawnTexts } from './details-change.ts'
import type { EditableMeeting, EditFormValues } from './meeting-edit.ts'
import { durationFields, durationOf, plainDate, rowStart } from './meeting-form.ts'

/*
 * What the form that edits a voting meeting (`14f`) was drawn with. It stands open while another
 * tab may change the same meeting, so only these say which of its values the organiser typed: a
 * save writes those, and what another tab saved in the others stays.
 */

/** The hidden fields with the values the form was drawn with, beside those of its texts. */
export const DRAWN_VALUE_FIELDS = {
  ...DRAWN_FIELDS,
  deadline: 'drawn_deadline',
  duration: 'drawn_duration',
  /** The start of a proposed date, once each. */
  start: 'drawn_start',
  /** `1` while the others' votes were to be visible, `0` while not. */
  visible: 'drawn_visible_choice',
} as const

/** A value that is missing is not known, so the form's counts as typed. */
export type DrawnValues = {
  areVotesVisible?: boolean
  deadline?: Temporal.PlainDate
  durationMinutes?: number
  starts: Temporal.PlainDateTime[]
  texts: DetailTexts
}

type Drawable = {
  areVotesVisible: boolean
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  place: string
  slots: readonly { startsAt: Temporal.PlainDateTime }[]
  title: string
}

/** The values of a form drawn from `current`. */
export function drawnValuesOf(current: Drawable): DrawnValues {
  let { areVotesVisible, deadline, description, durationMinutes, place, slots, title } = current
  return {
    areVotesVisible,
    deadline,
    durationMinutes,
    starts: slots.map((slot) => slot.startsAt),
    texts: { description, place, title },
  }
}

export function hasStart(
  starts: readonly Temporal.PlainDateTime[],
  start: Temporal.PlainDateTime,
): boolean {
  return starts.some((one) => one.equals(start))
}

/**
 * `form` with every value the organiser left as it was drawn taken from the meeting as it is now.
 * The date rows stay as they were sent: `keptRows` reads those.
 */
export function followMeeting(current: EditableMeeting, form: EditFormValues): EditFormValues {
  let { areVotesVisible, description, drawn, place, title } = form
  let { values } = drawn
  let typed = changedDetails(current, { description, drawn: values.texts, place, title })
  /* After the first vote the length is a line of text, and a locked choice sends nothing. */
  let isLengthTyped = !drawn.hasVotes && durationOf(form) !== values.durationMinutes
  let isVotesLocked = drawn.hasVotes && values.areVotesVisible === false
  let isVisibilityTyped = !isVotesLocked && areVotesVisible !== values.areVotesVisible
  let deadline = plainDate(form.deadline)
  let isDeadlineDrawn =
    deadline !== null && values.deadline !== undefined && deadline.equals(values.deadline)
  return {
    ...form,
    ...(isLengthTyped ? {} : durationFields(current.durationMinutes)),
    areVotesVisible: isVisibilityTyped ? areVotesVisible : current.areVotesVisible,
    deadline: isDeadlineDrawn ? current.deadline.toString() : form.deadline,
    description: typed.description === undefined ? current.description : description,
    place: typed.place === undefined ? current.place : place,
    title: typed.title === undefined ? current.title : title,
  }
}

/**
 * The date rows of `form` with their places in it, without the dates another tab has removed since
 * they were drawn. A second row with such a start is one the organiser typed. After the first vote
 * every row is: the dates drawn are lines of text.
 */
export function keptRows(
  current: EditableMeeting,
  form: EditFormValues,
): { index: number; row: EditFormValues['slots'][number] }[] {
  let { hasVotes, values } = form.drawn
  let stored = current.slots.map((slot) => slot.startsAt)
  let gone = hasVotes ? [] : values.starts.filter((start) => !hasStart(stored, start))
  return form.slots
    .map((row, index) => ({ index, row }))
    .filter(({ row }) => {
      let start = rowStart(row)
      let place = start === null ? -1 : gone.findIndex((one) => one.equals(start))
      if (place === -1) return true
      gone.splice(place, 1)
      return false
    })
}

/** A start as a field of the form carries it, read back by `plainStart`. */
export function startValue(start: Temporal.PlainDateTime): string {
  return start.toString({ smallestUnit: 'minute' })
}

export function plainStart(value: string): Temporal.PlainDateTime | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  try {
    return Temporal.PlainDateTime.from(value, { overflow: 'reject' })
  } catch {
    return null
  }
}

export function readDrawnValues(data: FormData): DrawnValues {
  let text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value : '')
  let duration = text(data.get(DRAWN_VALUE_FIELDS.duration))
  let visible = text(data.get(DRAWN_VALUE_FIELDS.visible))
  return {
    areVotesVisible: visible === '1' || visible === '0' ? visible === '1' : undefined,
    deadline: plainDate(text(data.get(DRAWN_VALUE_FIELDS.deadline))) ?? undefined,
    durationMinutes: /^\d{1,4}$/.test(duration) ? Number(duration) : undefined,
    starts: data
      .getAll(DRAWN_VALUE_FIELDS.start)
      .map((value) => plainStart(text(value)))
      .filter((start) => start !== null),
    texts: readDrawnTexts(data),
  }
}

/** The hidden fields that carry `drawn`, a date's start once each. */
export function drawnValueFields(drawn: DrawnValues): { name: string; value: string }[] {
  let { areVotesVisible, deadline, durationMinutes, starts, texts } = drawn
  let fields: [name: string, value: string | undefined][] = [
    [DRAWN_VALUE_FIELDS.title, texts.title],
    [DRAWN_VALUE_FIELDS.description, texts.description],
    [DRAWN_VALUE_FIELDS.place, texts.place],
    [DRAWN_VALUE_FIELDS.duration, durationMinutes?.toString()],
    [DRAWN_VALUE_FIELDS.deadline, deadline?.toString()],
    [
      DRAWN_VALUE_FIELDS.visible,
      areVotesVisible === undefined ? undefined : areVotesVisible ? '1' : '0',
    ],
    ...starts.map((start): [string, string] => [DRAWN_VALUE_FIELDS.start, startValue(start)]),
  ]
  return fields.flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }]))
}

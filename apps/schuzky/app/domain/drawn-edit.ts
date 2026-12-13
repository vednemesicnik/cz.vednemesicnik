import type { DetailTexts } from './detail-texts.ts'
import { DRAWN_FIELDS, readDrawnTexts } from './details-change.ts'
import { plainDate } from './meeting-form.ts'

/*
 * What the form that edits a voting meeting (`14f`) was drawn with. It stands open while another
 * tab may change the same meeting, so only these say which of its values the organiser typed.
 */

/** The hidden fields with the values the form was drawn with, beside those of its texts. */
export const DRAWN_VALUE_FIELDS = {
  ...DRAWN_FIELDS,
  deadline: 'drawn_deadline',
  duration: 'drawn_duration',
  /** The start of a proposed date, once each. */
  start: 'drawn_start',
} as const

/** A value that is missing is not known, so the meeting alone says whether it was typed. */
export type DrawnValues = {
  deadline?: Temporal.PlainDate
  durationMinutes?: number
  starts: Temporal.PlainDateTime[]
  texts: DetailTexts
}

type Drawable = {
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  place: string
  slots: readonly { startsAt: Temporal.PlainDateTime }[]
  title: string
}

/** The values of a form first drawn from `current`. */
export function drawnValuesOf(current: Drawable): DrawnValues {
  let { deadline, description, durationMinutes, place, slots, title } = current
  return {
    deadline,
    durationMinutes,
    starts: slots.map((slot) => slot.startsAt),
    texts: { description, place, title },
  }
}

/**
 * The values of a form drawn again over `current`: those it was first drawn with, since it keeps
 * what came of them, and the dates the meeting has got since, which are drawn in as well.
 */
export function redrawnValues(drawn: DrawnValues, current: Drawable): DrawnValues {
  let since = current.slots
    .map((slot) => slot.startsAt)
    .filter((start) => !drawn.starts.some((known) => known.equals(start)))
  return { ...drawn, starts: [...drawn.starts, ...since] }
}

function plainStart(value: string): Temporal.PlainDateTime | null {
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
  return {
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
  let { deadline, durationMinutes, starts, texts } = drawn
  let fields: [name: string, value: string | undefined][] = [
    [DRAWN_VALUE_FIELDS.title, texts.title],
    [DRAWN_VALUE_FIELDS.description, texts.description],
    [DRAWN_VALUE_FIELDS.place, texts.place],
    [DRAWN_VALUE_FIELDS.duration, durationMinutes?.toString()],
    [DRAWN_VALUE_FIELDS.deadline, deadline?.toString()],
    ...starts.map((start): [string, string] => [
      DRAWN_VALUE_FIELDS.start,
      start.toString({ smallestUnit: 'minute' }),
    ]),
  ]
  return fields.flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }]))
}

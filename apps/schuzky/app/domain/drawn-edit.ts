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
  /** `1` while the others' votes were to be visible, `0` while not. */
  visible: 'drawn_visible_choice',
} as const

/** A value that is missing is not known, so the meeting alone says whether it was typed. */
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

/** The values of a form first drawn from `current`. */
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

/**
 * The values of a form drawn again over `current`: those it was first drawn with where it keeps
 * what came of them, the meeting's where it was reset. Of the dates the meeting has no more, only
 * those that still stand in its rows, at `rowStarts`, were drawn: one added again was typed.
 */
export function redrawnValues(
  drawn: DrawnValues,
  current: Drawable,
  {
    isLengthReset,
    isVisibilityReset,
    rowStarts,
  }: {
    isLengthReset: boolean
    isVisibilityReset: boolean
    rowStarts: readonly Temporal.PlainDateTime[]
  },
): DrawnValues {
  let stored = current.slots.map((slot) => slot.startsAt)
  let isIn = (starts: readonly Temporal.PlainDateTime[], start: Temporal.PlainDateTime) =>
    starts.some((one) => one.equals(start))
  return {
    ...drawn,
    ...(isLengthReset ? { durationMinutes: current.durationMinutes } : {}),
    ...(isVisibilityReset ? { areVotesVisible: current.areVotesVisible } : {}),
    starts: [
      ...stored,
      ...drawn.starts.filter((start) => isIn(rowStarts, start) && !isIn(stored, start)),
    ],
  }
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
    ...starts.map((start): [string, string] => [
      DRAWN_VALUE_FIELDS.start,
      start.toString({ smallestUnit: 'minute' }),
    ]),
  ]
  return fields.flatMap(([name, value]) => (value === undefined ? [] : [{ name, value }]))
}

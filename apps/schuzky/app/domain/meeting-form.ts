import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  INVITEE_FIELDS,
  isAddressShaped,
  MAX_INVITEES,
  normalizeAddress,
} from './public/invitees.ts'
import { happeningWallClock, longDay, pragueDate, pragueInstant } from './time.ts'

/*
 * The new meeting's form (`12a`) read from what was sent and checked by the limits of `security.md`
 * § The app as a mailer, before anything is asked of the directory or the database. Pure: the
 * controller hands in the instant it checks against.
 */

export const MAX_TITLE = 120
export const MAX_DESCRIPTION = 1000
export const MAX_PLACE = 120

/** The lengths the form offers, in minutes; _Jiná_ takes any whole number between the two below. */
export const DURATIONS = [30, 60, 90, 120] as const
export const MIN_OTHER_DURATION = 15
export const MAX_OTHER_DURATION = 480

/** The form's field names, which the page and the controller share. */
export const FIELDS = {
  areVotesVisible: 'votes_visible',
  deadline: 'deadline',
  description: 'description',
  duration: 'duration',
  durationOther: 'duration_other',
  group: INVITEE_FIELDS.group,
  hasMeet: 'meet',
  invitee: INVITEE_FIELDS.invitee,
  invitedTyped: INVITEE_FIELDS.typed,
  openLink: 'open_link',
  place: 'place',
  slotDay: 'slot_day',
  slotTime: 'slot_time',
  submission: 'submission',
  title: 'title',
} as const

/** What was sent, as it was typed, so a refused form comes back as it was. */
export type MeetingFormValues = {
  areVotesVisible: boolean
  deadline: string
  description: string
  duration: string
  durationOther: string
  groups: string[]
  hasMeet: boolean
  /** _Vytvořit otevřený odkaz_ (`17a`). */
  hasOpenLink: boolean
  invitees: string[]
  invitedTyped: string
  place: string
  slots: { day: string; time: string }[]
  submission: string
  title: string
}

/** A field's error, by the field; a date row's by its place in the list. */
export type MeetingFormErrors = {
  deadline?: string
  description?: string
  duration?: string
  invitees?: string
  place?: string
  /** A row's error by its place, under its day, or under its time when only that is missing. */
  slotRows?: Record<number, { field: 'day' | 'time'; message: string }>
  slots?: string
  title?: string
}

/** The meeting as the form asks for it, its people and groups not yet expanded. */
export type MeetingDraft = {
  areVotesVisible: boolean
  deadline: Temporal.PlainDate
  description: string
  durationMinutes: number
  /** Groups by their lower-cased address, each once. */
  groups: string[]
  hasMeet: boolean
  hasOpenLink: boolean
  /** People and guests by their lower-cased address, each once, the organiser left out. */
  people: string[]
  place: string
  /** The proposed starts on the Prague wall clock, in time order. */
  slots: Temporal.PlainDateTime[]
  submissionKey: string
  title: string
}

export type MeetingFormCheck =
  | { draft: MeetingDraft; ok: true; values: MeetingFormValues }
  | { errors: MeetingFormErrors; ok: false; values: MeetingFormValues }

export const MESSAGES = {
  deadlineAfterFirst: (first: Temporal.PlainDate) =>
    tied`Zvolte konec hlasování před prvním termínem (${longDay(first)}).`,
  deadlineMissing: tied`Zvolte poslední den hlasování.`,
  deadlinePast: tied`Zvolte dnešní nebo pozdější datum.`,
  /* The extension's limit is the nearest date still to come, not the first proposed (copy
     `xyxwdvnn`): that one may have passed. */
  extensionAfterNearest: (nearest: Temporal.PlainDate) =>
    tied`Zvolte konec hlasování před nejbližším nadcházejícím termínem (${longDay(nearest)}).`,
  descriptionLong: tied`Zkraťte popis na nejvýš 1 000 znaků.`,
  duplicateSlot: tied`Zvolte jiný termín. Tento už v seznamu je.`,
  durationOther: tied`Zadejte celé číslo od ${MIN_OTHER_DURATION} do ${MAX_OTHER_DURATION}.`,
  invalidAddress: (value: string) => tied`Opravte e-mailovou adresu „${value}“.`,
  /* The groups chosen have no members, or only the organiser. */
  nobodyInGroups: (groups: number) =>
    tied`Pozvěte kromě sebe aspoň jednoho člověka. ${groups === 1 ? 'Z vybrané skupiny' : 'Z vybraných skupin'} není koho dalšího pozvat.`,
  noInvitee: tied`Pozvěte kromě sebe aspoň jednoho člověka nebo skupinu.`,
  noSlot: tied`Přidejte aspoň jeden termín.`,
  /* The dates left have all begun, which an extension allows (`14p`). */
  noSlotAhead: tied`Přidejte aspoň jeden termín, který ještě nezačal.`,
  pastSlot: tied`Zvolte budoucí termín.`,
  placeLong: tied`Zkraťte údaj o místě na nejvýš ${MAX_PLACE} znaků.`,
  slotDayMissing: tied`Zvolte den.`,
  slotTimeMissing: tied`Zvolte čas začátku.`,
  /* A new date at the time of one being removed (`14g`). */
  slotBeingRemoved: tied`Použijte tlačítko Vrátit u termínu, který odebíráte. Hlasy u něj zůstanou.`,
  titleLong: tied`Zkraťte název na nejvýš ${MAX_TITLE} znaků.`,
  titleMissing: tied`Napište název schůzky.`,
  tooManyInvitees: tied`Snižte počet pozvaných na ${MAX_INVITEES} nebo méně.`,
} as const

/** A length as the limits count it: code points, so an emoji is one character, as a person counts. */
export function characterCount(text: string): number {
  return [...text].length
}

/** A line of a one-line field: its line breaks are spaces and its ends trimmed. */
function oneLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim()
}

/** A plain-text description: every line break one `\n`, as a textarea sends `\r\n`. */
function plainText(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim()
}

function text(data: FormData, name: string): string {
  let value = data.get(name)
  return typeof value === 'string' ? value : ''
}

function texts(data: FormData, name: string): string[] {
  return data.getAll(name).filter((value): value is string => typeof value === 'string')
}

/** The addresses typed into the picker's box without becoming a chip, split at any separator. */
export function typedAddresses(typed: string): string[] {
  return typed
    .split(/[\s,;]+/)
    .map(normalizeAddress)
    .filter((value) => value !== '')
}

/** The fields of the people and groups a form invites, as they were sent. */
export type InviteeValues = Pick<MeetingFormValues, 'groups' | 'invitedTyped' | 'invitees'>

export function readInvitees(data: FormData): InviteeValues {
  return {
    groups: texts(data, FIELDS.group),
    invitedTyped: text(data, FIELDS.invitedTyped),
    invitees: texts(data, FIELDS.invitee),
  }
}

/**
 * The people and groups `values` name, each once, without `organiser`, who is invited anyway; and
 * the first address that is not one.
 */
export function checkAsked(
  values: InviteeValues,
  organiser?: string,
): { error?: string; groups: string[]; people: string[] } {
  let error: string | undefined
  let people: string[] = []
  for (let value of [
    ...values.invitees.map(normalizeAddress),
    ...typedAddresses(values.invitedTyped),
  ]) {
    if (value === '' || value === organiser || people.includes(value)) continue
    if (isAddressShaped(value)) people.push(value)
    else error ??= MESSAGES.invalidAddress(value)
  }
  let groups = [...new Set(values.groups.map(normalizeAddress).filter((value) => value !== ''))]
  return { error, groups, people }
}

/** The addresses the box read become chips and the box is spent, once all of them are addresses. */
export function withTypedAsChips<Values extends InviteeValues>(values: Values): Values {
  let typed = typedAddresses(values.invitedTyped)
  if (!typed.every(isAddressShaped)) return values
  return { ...values, invitedTyped: '', invitees: [...values.invitees, ...typed] }
}

/** The date rows as they were typed, the empty ones left out. */
export function readSlotRows(data: FormData): MeetingFormValues['slots'] {
  let days = texts(data, FIELDS.slotDay)
  let times = texts(data, FIELDS.slotTime)
  let rows = Math.max(days.length, times.length)
  return Array.from({ length: rows }, (_, index) => ({
    day: (days[index] ?? '').trim(),
    time: (times[index] ?? '').trim(),
  })).filter((slot) => slot.day !== '' || slot.time !== '')
}

/** Reads what was sent, nothing checked yet. */
export function readMeetingForm(data: FormData): MeetingFormValues {
  return {
    areVotesVisible: data.has(FIELDS.areVotesVisible),
    deadline: text(data, FIELDS.deadline).trim(),
    description: text(data, FIELDS.description),
    duration: text(data, FIELDS.duration),
    durationOther: text(data, FIELDS.durationOther).trim(),
    ...readInvitees(data),
    hasMeet: data.has(FIELDS.hasMeet),
    hasOpenLink: data.has(FIELDS.openLink),
    place: text(data, FIELDS.place),
    slots: readSlotRows(data),
    submission: text(data, FIELDS.submission),
    title: text(data, FIELDS.title),
  }
}

/** A date field's value, `null` when it holds none. */
export function plainDate(value: string): Temporal.PlainDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  try {
    return Temporal.PlainDate.from(value, { overflow: 'reject' })
  } catch {
    return null
  }
}

function plainTime(value: string): Temporal.PlainTime | null {
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(value)) return null
  try {
    return Temporal.PlainTime.from(value, { overflow: 'reject' })
  } catch {
    return null
  }
}

/** The length in minutes, `null` when _Jiná_ holds none the form takes. */
export function durationOf(
  values: Pick<MeetingFormValues, 'duration' | 'durationOther'>,
): number | null {
  let preset = DURATIONS.find((minutes) => String(minutes) === values.duration)
  if (preset !== undefined) return preset
  if (values.duration !== 'other') return null
  if (!/^\d{1,4}$/.test(values.durationOther)) return null
  let minutes = Number(values.durationOther)
  return minutes >= MIN_OTHER_DURATION && minutes <= MAX_OTHER_DURATION ? minutes : null
}

/** The title, the description and the place as they are stored, with the errors of each. */
export function checkTexts(values: Pick<MeetingFormValues, 'description' | 'place' | 'title'>): {
  description: string
  errors: Pick<MeetingFormErrors, 'description' | 'place' | 'title'>
  place: string
  title: string
} {
  let errors: Pick<MeetingFormErrors, 'description' | 'place' | 'title'> = {}

  let title = oneLine(values.title)
  if (title === '') errors.title = MESSAGES.titleMissing
  else if (characterCount(title) > MAX_TITLE) errors.title = MESSAGES.titleLong

  let description = plainText(values.description)
  if (characterCount(description) > MAX_DESCRIPTION) errors.description = MESSAGES.descriptionLong

  let place = oneLine(values.place)
  if (characterCount(place) > MAX_PLACE) errors.place = MESSAGES.placeLong

  return { description, errors, place, title }
}

/** The start a date row holds, `null` while its day or its time is missing. */
export function rowStart(row: MeetingFormValues['slots'][number]): Temporal.PlainDateTime | null {
  let day = plainDate(row.day)
  let time = plainTime(row.time)
  return day === null || time === null ? null : happeningWallClock(day.toPlainDateTime(time))
}

type SlotRowError = NonNullable<MeetingFormErrors['slotRows']>[number]

/**
 * The proposed starts the date rows hold, each row with an error of its own, so the one to fix is
 * the one it stands at. A row's start has to lie after `at` and stand in the list once; `known`
 * answers for a start the caller already stores: `true` takes it as it is, whenever it starts.
 */
export function checkSlotRows(
  rows: MeetingFormValues['slots'],
  at: Temporal.Instant,
  known: (start: Temporal.PlainDateTime) => SlotRowError | boolean = () => false,
): { errors: Record<number, SlotRowError>; starts: Temporal.PlainDateTime[] } {
  let errors: Record<number, SlotRowError> = {}
  let starts: Temporal.PlainDateTime[] = []
  rows.forEach((row, index) => {
    let day = plainDate(row.day)
    let time = plainTime(row.time)
    if (day === null) {
      errors[index] = { field: 'day', message: MESSAGES.slotDayMissing }
      return
    }
    if (time === null) {
      errors[index] = { field: 'time', message: MESSAGES.slotTimeMissing }
      return
    }
    let start = happeningWallClock(day.toPlainDateTime(time))
    let isKnown = known(start)
    if (typeof isKnown === 'object') {
      errors[index] = isKnown
      return
    }
    if (!isKnown && Temporal.Instant.compare(pragueInstant(start), at) <= 0) {
      errors[index] = { field: 'day', message: MESSAGES.pastSlot }
      return
    }
    if (starts.some((other) => other.equals(start))) {
      errors[index] = { field: 'day', message: MESSAGES.duplicateSlot }
      return
    }
    starts.push(start)
  })
  return { errors, starts }
}

/**
 * Checks the form by `12a`'s table. The invitees are counted here only as far as they are known
 * without the directory: the people and guests chosen, the organiser among them. The count after
 * the groups expand is the controller's, with `MESSAGES.tooManyInvitees`.
 *
 * @param organiser The lower-cased address of the one creating the meeting, never an invitee of
 *   their own choosing: they are invited anyway.
 * @param at The instant the form is checked at: a slot must start after it, the deadline may not
 *   be before its Prague day.
 */
export function checkMeetingForm(
  data: FormData,
  organiser: string,
  at: Temporal.Instant,
): MeetingFormCheck {
  let values = readMeetingForm(data)
  let { description, errors: textErrors, place, title } = checkTexts(values)
  let errors: MeetingFormErrors = { ...textErrors }

  let durationMinutes = durationOf(values)
  if (durationMinutes === null) errors.duration = MESSAGES.durationOther

  /* People and guests, each once, the organiser left out; a malformed one refuses the field. */
  let { error: askedError, groups, people } = checkAsked(values, organiser)
  if (askedError !== undefined) errors.invitees = askedError
  if (errors.invitees === undefined) {
    /* With the open link the organiser alone is enough: the rest come through it (`17a`). */
    if (people.length === 0 && groups.length === 0 && !values.hasOpenLink) {
      errors.invitees = MESSAGES.noInvitee
    } else if (people.length + 1 > MAX_INVITEES) {
      errors.invitees = MESSAGES.tooManyInvitees
    }
  }

  let { errors: slotRows, starts: slots } = checkSlotRows(values.slots, at)
  let today = pragueDate(at)
  if (values.slots.length === 0) errors.slots = MESSAGES.noSlot
  if (Object.keys(slotRows).length > 0) errors.slotRows = slotRows

  let deadline = plainDate(values.deadline)
  if (deadline === null) {
    errors.deadline = MESSAGES.deadlineMissing
  } else if (Temporal.PlainDate.compare(deadline, today) < 0) {
    errors.deadline = MESSAGES.deadlinePast
  } else {
    let first = [...slots].sort(Temporal.PlainDateTime.compare)[0]?.toPlainDate()
    if (first !== undefined && Temporal.PlainDate.compare(deadline, first) >= 0) {
      errors.deadline = MESSAGES.deadlineAfterFirst(first)
    }
  }

  if (Object.keys(errors).length > 0 || durationMinutes === null || deadline === null) {
    return { errors, ok: false, values }
  }

  return {
    draft: {
      areVotesVisible: values.areVotesVisible,
      deadline,
      description,
      durationMinutes,
      groups,
      hasMeet: values.hasMeet,
      hasOpenLink: values.hasOpenLink,
      people,
      place,
      /* In time order, as the page lists them and the invitation sends them. */
      slots: [...slots].sort(Temporal.PlainDateTime.compare),
      submissionKey: values.submission,
      title,
    },
    ok: true,
    values,
  }
}

/**
 * The nearest proposed date from `today` on, before which an extended voting has to end (`14i`),
 * or `null` when no date is left to vote on.
 */
export function extensionLimit(
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): Temporal.PlainDate | null {
  let later = slots
    .map((slot) => slot.startsAt.toPlainDate())
    .filter((day) => Temporal.PlainDate.compare(day, today) >= 0)
    .sort(Temporal.PlainDate.compare)
  return later[0] ?? null
}

/**
 * The last day voting may be extended to (`14i`): the day before the nearest date still to come,
 * or `null` when that is before `today` and ⋯ offers no extension (`14b`).
 */
export function lastExtensionDay(
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): Temporal.PlainDate | null {
  let limit = extensionLimit(slots, today)
  if (limit === null) return null
  let last = limit.subtract({ days: 1 })
  return Temporal.PlainDate.compare(last, today) < 0 ? null : last
}

/**
 * Whether voting still runs tomorrow: as it is, only once its end is moved, or no more. What an
 * e-mail the day's cap stopped can wait for.
 */
export type VotingTomorrow = 'extendable' | 'over' | 'runs'

export function votingTomorrow(
  meeting: {
    deadline: Temporal.PlainDate
    slots: readonly { startsAt: Temporal.PlainDateTime }[]
  },
  today: Temporal.PlainDate,
): VotingTomorrow {
  if (Temporal.PlainDate.compare(meeting.deadline, today) > 0) return 'runs'
  let last = lastExtensionDay(meeting.slots, today)
  return last !== null && Temporal.PlainDate.compare(last, today) > 0 ? 'extendable' : 'over'
}

export type ExtensionCheck =
  | { deadline: Temporal.PlainDate; ok: true }
  | { error: string; ok: false }

/**
 * Checks the new last day of voting (`14i`): today or later, and before the nearest proposed date
 * still to come.
 */
export function checkExtension(
  value: string,
  slots: readonly { startsAt: Temporal.PlainDateTime }[],
  today: Temporal.PlainDate,
): ExtensionCheck {
  let deadline = plainDate(value.trim())
  if (deadline === null) return { error: MESSAGES.deadlineMissing, ok: false }
  if (Temporal.PlainDate.compare(deadline, today) < 0) {
    return { error: MESSAGES.deadlinePast, ok: false }
  }
  let limit = extensionLimit(slots, today)
  if (limit === null || Temporal.PlainDate.compare(deadline, limit) >= 0) {
    return { error: MESSAGES.extensionAfterNearest(limit ?? today), ok: false }
  }
  return { deadline, ok: true }
}

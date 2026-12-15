import { DETAILS, type Details, type DetailTexts } from './detail-texts.ts'
import { checkTexts, FIELDS } from './meeting-form.ts'

/*
 * The form that changes a confirmed meeting's title, description and place (`product.md`
 * § Changing a confirmed meeting's title, description and place). It carries the texts it was drawn
 * with, so a save sends only what the organiser changed: a place somebody corrected in the calendar,
 * or in another tab, is not put back by whoever fixes a typo in the title.
 */

/** What the name of every hidden field with a drawn value starts with. */
export const DRAWN_PREFIX = 'drawn_'

/** The hidden fields with the texts the form was drawn with, named from `DRAWN_PREFIX`. */
export const DRAWN_FIELDS = {
  description: 'drawn_description',
  place: 'drawn_place',
  title: 'drawn_title',
} as const

/** What was sent, as it was typed. */
export type DetailsForm = Details & {
  /** The text each field was drawn with; a field without one counts as changed. */
  drawn: DetailTexts
}

/** The form as it is first drawn: the meeting as it is stored. */
export function storedDetails({ description, place, title }: Details): DetailsForm {
  return { description, drawn: { description, place, title }, place, title }
}

function textIn(data: FormData, name: string): string | undefined {
  let value = data.get(name)
  return typeof value === 'string' ? value : undefined
}

/** The texts a form says it was drawn with. */
export function readDrawnTexts(data: FormData): DetailTexts {
  let drawn: DetailTexts = {}
  for (let name of DETAILS) {
    let value = textIn(data, DRAWN_FIELDS[name])
    if (value !== undefined) drawn[name] = value
  }
  return drawn
}

/** Reads what the form sent, nothing checked yet. */
export function readDetailsForm(data: FormData): DetailsForm {
  return {
    description: textIn(data, FIELDS.description) ?? '',
    drawn: readDrawnTexts(data),
    place: textIn(data, FIELDS.place) ?? '',
    title: textIn(data, FIELDS.title) ?? '',
  }
}

/**
 * The fields the organiser changed, as they would be stored. Both sides are read the same way, so
 * the line ends a browser sends are no change.
 */
function typedDetails(form: DetailsForm): DetailTexts {
  let typed = checkTexts(form)
  let drawn = checkTexts({ description: '', place: '', title: '', ...form.drawn })
  let changed: DetailTexts = {}
  for (let name of DETAILS) {
    if (form.drawn[name] === undefined || typed[name] !== drawn[name]) changed[name] = typed[name]
  }
  return changed
}

/**
 * What saving `form` changes in the meeting as it is now: what was typed there wins. While an earlier
 * change `mayLand`, a field that comes back from an unsaved form counts as changed even where the
 * meeting says the same: sent again, it keeps the earlier change from landing after it.
 */
export function changedDetails(current: Details, form: DetailsForm, mayLand = false): DetailTexts {
  let typed = typedDetails(form)
  let changed: DetailTexts = {}
  for (let name of DETAILS) {
    let text = typed[name]
    if (text === undefined) continue
    let isSentAgain = mayLand && form.drawn[name] === undefined
    if (isSentAgain || text !== current[name]) changed[name] = text
  }
  return changed
}

/**
 * A form that was not saved, drawn again over the meeting as it is now. A field the organiser
 * changed keeps what they typed and stays a changed one, whatever they type next: the change just
 * sent may land yet, and the old text put back has to be sent then. The others follow the meeting.
 */
export function redrawnDetails(current: Details, form: DetailsForm): DetailsForm {
  let typed = typedDetails(form)
  let redrawn = storedDetails(current)
  for (let name of DETAILS) {
    if (typed[name] === undefined) continue
    redrawn[name] = form[name]
    delete redrawn.drawn[name]
  }
  return redrawn
}

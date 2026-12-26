import { isHttpsUrl } from '@vednemesicnik/ui/public/https-url.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

/*
 * What a task may hold (`product.md` § A task), checked the same in the browser and on the server,
 * and the words of its form (`15a`, `15b`). Under `public/`, so the browser may load it.
 */

export const TITLE_MAX_LENGTH = 120
export const DESCRIPTION_MAX_LENGTH = 4000
export const LINKS_MAX = 5
export const LINK_URL_MAX_LENGTH = 2000
export const LINK_LABEL_MAX_LENGTH = 80
export const EARLIEST_DEADLINE = '2000-01-01'

/** The names of the form's fields; the two of a link stand in it once for each card. */
export const TASK_FIELDS = {
  description: 'description',
  dueOn: 'due-on',
  linkLabel: 'link-label',
  linkUrl: 'link-url',
  title: 'title',
} as const

/** One card of a link as it was typed. */
export type LinkInput = { label: string; url: string }

/** The form as it was typed; `dueOn` is what a date field sends, `2026-12-31` or nothing. */
export type TaskInput = {
  description: string
  dueOn: string
  links: readonly LinkInput[]
  title: string
}

/** What a task keeps of the form. */
export type TaskContent = {
  description: string | null
  dueOn: string | null
  links: { label: string | null; url: string }[]
  title: string
}

/** Where an error belongs; a card's fields by its number, from 1. */
export type TaskFieldKey =
  | 'description'
  | 'due-on'
  | 'links'
  | 'title'
  | `link-${number}-label`
  | `link-${number}-url`

export type TaskFieldError = { key: TaskFieldKey; message: string }

export type TaskCheck = { content: TaskContent; ok: true } | { errors: TaskFieldError[]; ok: false }

export const TITLE_MISSING = 'Zadejte název úkolu.'
export const TITLE_TOO_LONG = `Zkraťte název na nejvýš ${TITLE_MAX_LENGTH} znaků.`
export const DESCRIPTION_TOO_LONG = tied`Zkraťte popis na nejvýš 4\u00a0000 znaků.`
export const LINK_URL_NOT_HTTPS = tied`Zadejte adresu, která začíná na https:// a obsahuje doménu.`
export const LINK_URL_TOO_LONG = tied`Použijte kratší adresu, nejvýš 2\u00a0000 znaků.`
export const LINK_URL_MISSING = 'Doplňte adresu, nebo popisek smažte.'
export const LINK_LABEL_TOO_LONG = `Zkraťte popisek na nejvýš ${LINK_LABEL_MAX_LENGTH} znaků.`
export const LINKS_LIMIT = `Úkol může mít nejvýš ${LINKS_MAX} odkazů.`
export const DEADLINE_INVALID = 'Zadejte platné datum.'

/** The form as it was sent, or as it stands in the browser. */
export function readTaskInput(form: FormData): TaskInput {
  let text = (name: string) => String(form.get(name) ?? '')
  let labels = form.getAll(TASK_FIELDS.linkLabel).map(String)
  return {
    description: text(TASK_FIELDS.description),
    dueOn: text(TASK_FIELDS.dueOn),
    links: form
      .getAll(TASK_FIELDS.linkUrl)
      .map((url, index) => ({ label: labels[index] ?? '', url: String(url) })),
    title: text(TASK_FIELDS.title),
  }
}

/** A text as the task keeps it: its line ends as one character, whatever the browser sent. */
function asKept(text: string): string {
  return text.normalize('NFC').replaceAll('\r\n', '\n').trim()
}

/** A text of one line as the task keeps it. */
function asKeptLine(text: string): string {
  return asKept(text).replaceAll(/\s+/g, ' ')
}

/** How many characters the task would keep of a text; an emoji is one, as is a line end. */
export function textLength(text: string): number {
  return [...asKept(text)].length
}

/** The same of a text of one line, whose runs of spaces the task keeps as one. */
export function lineLength(text: string): number {
  return textLength(asKeptLine(text))
}

/**
 * Whether a date field's value is a day that exists. One before 2000 is a year typed in two digits,
 * which the field sends as `0026`.
 */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < EARLIEST_DEADLINE) return false
  let day = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value)
}

/** What is wrong with a card's address, or `null`. */
function urlError({ label, url }: LinkInput): string | null {
  if (url === '') return label === '' ? null : LINK_URL_MISSING
  if (textLength(url) > LINK_URL_MAX_LENGTH) return LINK_URL_TOO_LONG
  return isHttpsUrl(url) ? null : LINK_URL_NOT_HTTPS
}

/**
 * Checks the form whole and answers with what the task keeps, or with every error in the order of
 * the fields. A card with neither an address nor a label is left out without a word, and still
 * counts in the numbers of the ones after it, since the form shows it.
 */
export function checkTask(input: TaskInput): TaskCheck {
  let title = asKeptLine(input.title)
  let description = asKept(input.description)
  let links = input.links.map(({ label, url }) => ({ label: asKeptLine(label), url: asKept(url) }))
  let dueOn = input.dueOn.trim()
  let errors: TaskFieldError[] = []

  if (title === '') errors.push({ key: 'title', message: TITLE_MISSING })
  if (textLength(title) > TITLE_MAX_LENGTH) errors.push({ key: 'title', message: TITLE_TOO_LONG })
  if (textLength(description) > DESCRIPTION_MAX_LENGTH) {
    errors.push({ key: 'description', message: DESCRIPTION_TOO_LONG })
  }
  let written = links.filter(({ label, url }) => label !== '' || url !== '')
  if (written.length > LINKS_MAX) errors.push({ key: 'links', message: LINKS_LIMIT })
  links.forEach((link, index) => {
    let number = index + 1
    let wrong = urlError(link)
    if (wrong !== null) errors.push({ key: `link-${number}-url`, message: wrong })
    if (textLength(link.label) > LINK_LABEL_MAX_LENGTH) {
      errors.push({ key: `link-${number}-label`, message: LINK_LABEL_TOO_LONG })
    }
  })
  if (dueOn !== '' && !isDay(dueOn)) errors.push({ key: 'due-on', message: DEADLINE_INVALID })

  if (errors.length > 0) return { errors, ok: false }
  return {
    content: {
      description: description === '' ? null : description,
      dueOn: dueOn === '' ? null : dueOn,
      links: written.map(({ label, url }) => ({ label: label === '' ? null : label, url })),
      title,
    },
    ok: true,
  }
}

/** `Úkol se neuložil — 2 chyby`, over the errors (`15b`). */
export function summaryTitle(count: number): string {
  let noun = count === 1 ? 'chyba' : count < 5 ? 'chyby' : 'chyb'
  return `Úkol se neuložil — ${count} ${noun}`
}

/** An error as the summary says it: a link's by the number on its card. */
export function summaryMessage({ key, message }: TaskFieldError): string {
  let number = /^link-(\d+)-/.exec(key)?.[1]
  return number === undefined ? message : `${linkTitle(Number(number))}: ${message}`
}

/** `Odkaz 1`, the name of a card. */
export function linkTitle(number: number): string {
  return `Odkaz ${number}`
}

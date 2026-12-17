import type { GuideDraft } from '../../data/guides.server.ts'
import { bodyProblem } from '../../domain/markdown/body-problem.ts'
import { formText } from '../settings/change-steps.ts'
import { parseVisibility } from './guide-access.ts'
import {
  BODY_MISSING,
  bodyTooLong,
  IMAGE_REFUSED,
  KEY_FORMAT,
  KEY_MISSING,
  KEY_OFFERED,
  KEY_RESERVED,
  keyTooLong,
  linkRefused,
  TITLE_MISSING,
  titleTooLong,
  TOO_DEEP,
  VISIBILITY_MISSING,
} from './guide-words.ts'

/** The limits of a guide (product decision 11, `security.md` § What members write). */
export const TITLE_MAX_LENGTH = 120
export const BODY_MAX_LENGTH = 40_000
export const KEY_MAX_LENGTH = 60

/* Lower-case letters, digits and single hyphens between them (`security.md` § The shared path). */
const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/* A key that is an address of its own under `/guides/`, which a guide's page would shadow. */
const RESERVED_KEYS: ReadonlySet<string> = new Set(['new'])

/** What the form was sent with, as it is drawn again. */
export type GuideValues = { body: string; key: string; title: string; visibility: string }

/** Why a field was refused, by field, in the order the form draws them. */
export type GuideErrors = { body?: string; key?: string; title?: string; visibility?: string }

export type GuideCheck =
  | { draft: GuideDraft; key: string; ok: true }
  | { errors: GuideErrors; ok: false; values: GuideValues }

/** How many characters a text has, as a person counts them rather than as UTF-16 units. */
export function lengthOf(text: string): number {
  return [...text].length
}

/**
 * What the form sent (`13a`, `13b`). A browser sends a textarea's lines with `\r\n`; the body is
 * kept with `\n`, so its length is what the person sees.
 */
export function readGuideValues(context: { get(key: unknown): unknown }): GuideValues {
  return {
    body: formText(context, 'body').replaceAll('\r\n', '\n'),
    key: formText(context, 'key').trim(),
    title: formText(context, 'title').trim(),
    visibility: formText(context, 'visibility'),
  }
}

/**
 * A key made of a title, offered when the key is still empty (`13b`): without diacritics, in lower
 * case, with a hyphen for every run of anything else, within the key's limit.
 */
export function keyFromTitle(title: string): string {
  let key = title
    .normalize('NFD')
    .replaceAll(/\p{Mn}/gu, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
  return key.slice(0, KEY_MAX_LENGTH).replace(/-+$/, '')
}

function keyError(key: string): string | undefined {
  if (key === '') return KEY_MISSING
  if (key.length > KEY_MAX_LENGTH) return keyTooLong(KEY_MAX_LENGTH)
  if (!KEY_PATTERN.test(key)) return KEY_FORMAT
  if (RESERVED_KEYS.has(key)) return KEY_RESERVED
  return undefined
}

function bodyError(body: string): string | undefined {
  if (body.trim() === '') return BODY_MISSING
  if (lengthOf(body) > BODY_MAX_LENGTH) return bodyTooLong(BODY_MAX_LENGTH)
  let problem = bodyProblem(body)
  if (problem === null) return undefined
  if (problem.kind === 'image') return IMAGE_REFUSED
  if (problem.kind === 'link') return linkRefused(problem.text)
  return TOO_DEEP
}

/**
 * What stops a preview (`13a`): a title or a body over its limit, which a preview never parses, so
 * it costs no more than a save may (`security.md` § What members write).
 */
export function previewErrors({ body, title }: GuideValues): GuideErrors {
  let errors: GuideErrors = {}
  if (lengthOf(title) > TITLE_MAX_LENGTH) errors.title = titleTooLong(TITLE_MAX_LENGTH)
  if (lengthOf(body) > BODY_MAX_LENGTH) errors.body = bodyTooLong(BODY_MAX_LENGTH)
  return errors
}

/**
 * Checks a guide a member sent (`13e`): a title and a body within their limits, a body the save
 * may store, a key of the right shape for a new guide, and a visibility the person may write.
 *
 * @param key The guide's key when it exists, since a key is never changed; `null` for a new one.
 * @param writableKeys The visibilities the person may choose.
 */
export function checkGuide(
  values: GuideValues,
  key: string | null,
  writableKeys: ReadonlySet<string>,
): GuideCheck {
  let errors: GuideErrors = {}
  let { body, title } = values

  if (title === '') errors.title = TITLE_MISSING
  else if (lengthOf(title) > TITLE_MAX_LENGTH) errors.title = titleTooLong(TITLE_MAX_LENGTH)

  let chosenKey = key ?? values.key
  if (key === null && chosenKey === '' && keyFromTitle(title) !== '') {
    errors.key = KEY_OFFERED
  } else if (key === null) {
    let error = keyError(chosenKey)
    if (error !== undefined) errors.key = error
  }

  let bodyRefusal = bodyError(body)
  if (bodyRefusal !== undefined) errors.body = bodyRefusal

  let sectionId = parseVisibility(values.visibility)
  if (sectionId === undefined || !writableKeys.has(values.visibility)) {
    errors.visibility = VISIBILITY_MISSING
  }

  if (Object.keys(errors).length > 0 || sectionId === undefined) {
    return { errors, ok: false, values: withOfferedKey(values, key) }
  }
  return { draft: { body, sectionId, title }, key: chosenKey, ok: true }
}

/**
 * The values to draw again, with a key made of the title where a new guide's key is still empty,
 * so the person sees the key before it is locked (`13b`, without script).
 */
export function withOfferedKey(values: GuideValues, key: string | null): GuideValues {
  if (key !== null) return { ...values, key }
  if (values.key !== '' || values.title === '') return values
  return { ...values, key: keyFromTitle(values.title) }
}

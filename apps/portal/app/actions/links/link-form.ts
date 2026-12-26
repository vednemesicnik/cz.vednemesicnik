import { isHttpsUrl } from '@vednemesicnik/ui/public/https-url.ts'

import type { LinkDraft } from '../../data/links.server.ts'
import { formText } from '../settings/change-steps.ts'
import { parseSectionKey } from './link-access.ts'
import {
  DESCRIPTION_MAX_LENGTH,
  DESCRIPTION_TOO_LONG,
  LABEL_MAX_LENGTH,
  LABEL_MISSING,
  LABEL_TOO_LONG,
  SECTION_MISSING,
  URL_MAX_LENGTH,
  URL_NOT_HTTPS,
  URL_TOO_LONG,
} from './link-words.ts'

/** What the link's dialog was sent with, as it is drawn again. */
export type LinkValues = { description: string; label: string; section: string; url: string }

/** Why a field was refused, by field. */
export type LinkErrors = { description?: string; label?: string; section?: string; url?: string }

export type LinkCheck =
  | { draft: LinkDraft; ok: true }
  | { errors: LinkErrors; ok: false; values: LinkValues }

/** What the dialog sent (`15b`). */
export function readLinkValues(context: { get(key: unknown): unknown }): LinkValues {
  return {
    description: formText(context, 'description'),
    label: formText(context, 'label'),
    section: formText(context, 'section'),
    url: formText(context, 'url'),
  }
}

/**
 * Checks a link a member sent (`15b`, `security.md` § The links): a label, an `https:` address,
 * an optional description, each within its length, and a section the person may keep.
 *
 * @param keptKeys The keys of the sections the person may keep, `everyone` included.
 */
export function checkLink(values: LinkValues, keptKeys: ReadonlySet<string>): LinkCheck {
  let label = values.label.trim()
  let url = values.url.trim()
  let description = values.description.trim()
  let errors: LinkErrors = {}

  if (label === '') errors.label = LABEL_MISSING
  else if ([...label].length > LABEL_MAX_LENGTH) errors.label = LABEL_TOO_LONG

  if (url.length > URL_MAX_LENGTH) errors.url = URL_TOO_LONG
  else if (!isHttpsUrl(url)) errors.url = URL_NOT_HTTPS

  if ([...description].length > DESCRIPTION_MAX_LENGTH) errors.description = DESCRIPTION_TOO_LONG

  let sectionId = parseSectionKey(values.section)
  if (sectionId === undefined || !keptKeys.has(values.section)) errors.section = SECTION_MISSING

  if (Object.keys(errors).length > 0 || sectionId === undefined) {
    return { errors, ok: false, values: { ...values, description, label, url } }
  }
  return {
    draft: { description: description === '' ? null : description, label, sectionId, url },
    ok: true,
  }
}

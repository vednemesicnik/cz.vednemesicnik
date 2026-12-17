import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Link } from '../../data/links.server.ts'
import { canKeep, type Membership } from '../../domain/membership.ts'

/* Who may do what with the links, as every action of `/links` reads it (`security.md` § Who sees
   what, § Who may change what). */

/** The key of _Pro všechny_ in an address or a form, which holds no section's id. */
export const EVERYONE_KEY = 'everyone'

/** A section's key in an address or a form: its id, or `everyone` for _Pro všechny_. */
export function sectionKey(sectionId: string | null): string {
  return sectionId === null ? EVERYONE_KEY : sectionId
}

/** The section a key names, `null` for _Pro všechny_, or `undefined` for a key that names none. */
export function parseSectionKey(value: string | null): string | null | undefined {
  if (value === EVERYONE_KEY) return null
  return isRowId(value) ? value : undefined
}

/**
 * Whether the person may change `link` where it stands. A link they may not keep answers as one
 * that does not exist, so its existence leaks nothing.
 */
export function isKeptBy(membership: Membership, link: Link | null): link is Link {
  return link !== null && canKeep(membership, link.sectionId)
}

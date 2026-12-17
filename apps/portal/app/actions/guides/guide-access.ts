import type { GuideSummary } from '../../data/guides.server.ts'
import { canKeep, type Membership } from '../../domain/membership.ts'

/* Who may read and write which guide, as every action of `/guides` reads it (`security.md` § Who
   sees what, § Who may change what). */

/** The visibility of a shared guide in a form, which holds no section's id. */
export const SHARED_KEY = 'shared'

/** A guide's visibility in a form: its section's id, or `shared`. */
export function visibilityKey(sectionId: number | null): string {
  return sectionId === null ? SHARED_KEY : String(sectionId)
}

/** The section a visibility names, `null` for shared, or `undefined` for one that names none. */
export function parseVisibility(value: string): number | null | undefined {
  if (value === SHARED_KEY) return null
  return /^[1-9][0-9]{0,15}$/.test(value) ? Number(value) : undefined
}

/**
 * Whether the person may read `guide`: one of their sections' or a shared one. A guide they may
 * not read answers as one that does not exist (`12e`), so its existence leaks nothing.
 */
export function canRead<T extends Pick<GuideSummary, 'sectionId'>>(
  membership: Membership,
  guide: T | null,
): guide is T {
  if (guide === null) return false
  return guide.sectionId === null || membership.sections.some(({ id }) => id === guide.sectionId)
}

/** Whether the person may change, move or delete a guide where it stands (product decision 8). */
export function canWrite(membership: Membership, sectionId: number | null): boolean {
  return canKeep(membership, sectionId)
}

/**
 * The address a shared guide has without a session (product decision 10), which its page offers
 * to copy and its form names before the person shares it.
 */
export function sharedPath(key: string): string {
  return `/shared/${key}`
}

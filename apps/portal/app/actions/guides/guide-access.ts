import { isRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import type { Guide, GuideStore, GuideSummary } from '../../data/guides.server.ts'
import { canKeep, type Membership } from '../../domain/membership.ts'
import {
  SHARED_OPTION_NAME,
  sectionOptionDetail,
  sectionOptionName,
  sharedOptionDetail,
} from './guide-words.ts'

/* Who may read and write which guide, as every action of `/guides` reads it (`security.md` § Who
   sees what, § Who may change what). */

/** One choice of _Kdo ho uvidí_: a section the person may write, or shared. */
export type VisibilityOption = { detail: string; key: string; name: string }

/** The visibility of a shared guide in a form, which holds no section's id. */
export const SHARED_KEY = 'shared'

/** A guide's visibility in a form: its section's id, or `shared`. */
export function visibilityKey(sectionId: string | null): string {
  return sectionId === null ? SHARED_KEY : sectionId
}

/** The section a visibility names, `null` for shared, or `undefined` for one that names none. */
export function parseVisibility(value: string): string | null | undefined {
  if (value === SHARED_KEY) return null
  return isRowId(value) ? value : undefined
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
export function canWrite(membership: Membership, sectionId: string | null): boolean {
  return canKeep(membership, sectionId)
}

/**
 * The address a shared guide has without a session (product decision 10), which its page offers
 * to copy and its form names before the person shares it.
 */
export function sharedPath(key: string): string {
  return `/shared/${key}`
}

/** The choices of _Kdo ho uvidí_ the person may make: their writable sections, then shared. */
export function visibilityOptions(membership: Membership, key: string): VisibilityOption[] {
  let options: VisibilityOption[] = membership.sections
    .filter((section) => canWrite(membership, section.id))
    .map((section) => ({
      detail: sectionOptionDetail(section.groupEmail),
      key: visibilityKey(section.id),
      name: sectionOptionName(section.name),
    }))
  if (canWrite(membership, null)) {
    options.push({
      detail: sharedOptionDetail(sharedPath(key === '' ? '…' : key)),
      key: SHARED_KEY,
      name: SHARED_OPTION_NAME,
    })
  }
  return options
}

/**
 * Where a new guide starts (`13b`): the section whose members keep content, the narrowest choice
 * for who writes it, so publishing is a step taken on purpose.
 */
export function initialVisibility(membership: Membership): string {
  let keeper = membership.sections.find((section) => section.keepsContent)
  return keeper === undefined ? SHARED_KEY : visibilityKey(keeper.id)
}

/** The guide under `key` if the person may read it, else `null`, as if it did not exist. */
export async function readableGuide(
  guides: GuideStore,
  membership: Membership,
  key: string | undefined,
): Promise<Guide | null> {
  if (key === undefined) return null
  let guide = await guides.find(key)
  return canRead(membership, guide) ? guide : null
}

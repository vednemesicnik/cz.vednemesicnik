import type { Database } from 'remix/data-table'

import { sections } from './schema.generated.ts'

/** Who asks for a change: the `id` of their row and the groups the membership service answered _member_ for. */
export type Keeper = { groups: readonly string[]; id: string }

/**
 * Whether the keeper may change what is in `sectionId` (`null`: _Pro všechny_),
 * read inside the caller's transaction (`security.md` § Who may change what): the group of the
 * section marked to keep content is among their groups, and for a section, that section's group
 * too. `not-found` when the section is gone.
 */
export async function mayKeep(
  database: Database,
  keeper: Keeper,
  sectionId: string | null,
): Promise<'not-found' | 'not-keeper' | null> {
  let groups = new Set(keeper.groups.map((group) => group.toLowerCase()))
  let marked = await database.findOne(sections, { where: { keeps_content: true } })
  if (marked === null || !groups.has(marked.group_email)) return 'not-keeper'
  if (sectionId === null) return null

  let section = await database.find(sections, sectionId)
  if (section === null) return 'not-found'
  return groups.has(section.group_email) ? null : 'not-keeper'
}

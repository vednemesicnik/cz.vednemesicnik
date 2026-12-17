import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'

/** Who asks for a change: their address and the groups the membership service answered _member_ for. */
export type Keeper = { email: string; groups: readonly string[] }

/**
 * Whether the keeper may change what is in `sectionId` (`null`: _Pro všechny_, or a shared guide),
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
  let marked = await database.exec(sql`SELECT group_email FROM sections WHERE keeps_content = 1`)
  let markedGroup = marked.rows?.[0]?.['group_email']
  if (typeof markedGroup !== 'string' || !groups.has(markedGroup)) return 'not-keeper'
  if (sectionId === null) return null

  let found = await database.exec(sql`SELECT group_email FROM sections WHERE id = ${sectionId}`)
  let group = found.rows?.[0]?.['group_email']
  if (typeof group !== 'string') return 'not-found'
  return groups.has(group) ? null : 'not-keeper'
}

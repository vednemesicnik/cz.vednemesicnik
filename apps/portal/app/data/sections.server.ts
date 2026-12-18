import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { stamp } from '../domain/time.ts'
import { administers } from './administrators.server.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { type Direction, moveOneStep } from './order.ts'

/**
 * The sections of the overview, each opened by one Google group (`20a`, `20b`), in their order.
 *
 * At most one carries `keepsContent`: its group's members are the members of the association who
 * keep the links (product decisions 8, 20). The mark is set by a save that asks for
 * it, which takes it from the section that had it in the same transaction; a save never takes it
 * away otherwise, and the marked section cannot be removed, nor one that holds a link. A move
 * carries the order the administrator saw, and is refused when somebody changed it first.
 * Every change checks first that the one asking still administers.
 */
export type Section = {
  /** The group's address, lower-cased. */
  groupEmail: string
  id: string
  keepsContent: boolean
  name: string
}

/** What an administrator saves for a section. */
export type SectionDraft = {
  groupEmail: string
  /** `true` moves the mark here; `false` leaves it where it is. */
  keepsContent: boolean
  name: string
}

export type SectionStore = {
  /** Adds a section at the end of the order. */
  add(actor: string, draft: SectionDraft, when: Temporal.Instant): Promise<ChangeResult>
  find(id: string): Promise<Section | null>
  list(): Promise<Section[]>
  /**
   * Moves a section one place up or down in the order.
   *
   * @param seen The ids of the sections in the order the administrator saw.
   */
  move(
    actor: string,
    id: string,
    seen: readonly string[],
    direction: Direction,
  ): Promise<ChangeResult>
  remove(actor: string, id: string): Promise<ChangeResult>
  update(actor: string, id: string, draft: SectionDraft): Promise<ChangeResult>
}

function toSection(row: Record<string, unknown>): Section {
  return {
    groupEmail: String(row['group_email']),
    id: String(row['id']),
    keepsContent: Number(row['keeps_content']) === 1,
    name: String(row['name']),
  }
}

/** Which unique value another section already holds, or `null`. */
async function clash(
  database: Database,
  draft: SectionDraft,
  exceptId: string,
): Promise<'duplicate-group' | 'duplicate-name' | null> {
  let result = await database.exec(
    sql`SELECT name, group_email FROM sections
      WHERE id != ${exceptId} AND (name = ${draft.name} OR group_email = ${draft.groupEmail})`,
  )
  for (let row of result.rows ?? []) {
    if (String(row['group_email']) === draft.groupEmail) return 'duplicate-group'
    if (String(row['name']) === draft.name) return 'duplicate-name'
  }
  return null
}

export function createSectionStore(database: Database): SectionStore {
  return {
    add(actor, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')
          let clashing = await clash(db, draft, '')
          if (clashing !== null) return REFUSED(clashing)

          if (draft.keepsContent) await db.exec(sql`UPDATE sections SET keeps_content = 0`)
          await db.exec(
            sql`INSERT INTO sections (id, name, group_email, position, keeps_content, created_at)
              VALUES (${newRowId()}, ${draft.name}, ${draft.groupEmail},
                (SELECT COALESCE(MAX(position), 0) + 1 FROM sections),
                ${draft.keepsContent ? 1 : 0}, ${stamp(when)})`,
          )
          return DONE
        }),
      )
    },

    async find(id) {
      let result = await database.exec(sql`SELECT * FROM sections WHERE id = ${id}`)
      let row = result.rows?.[0]
      return row === undefined ? null : toSection(row)
    },

    async list() {
      let result = await database.exec(sql`SELECT * FROM sections ORDER BY position, rowid`)
      return (result.rows ?? []).map(toSection)
    },

    move(actor, id, seen, direction) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')

          let result = await db.exec(sql`SELECT id FROM sections ORDER BY position, rowid`)
          let current = (result.rows ?? []).map((row) => String(row['id']))
          let order = moveOneStep(current, seen, id, direction)
          if (order === null) return REFUSED('changed')

          for (let [index, sectionId] of order.entries()) {
            await db.exec(sql`UPDATE sections SET position = ${index + 1} WHERE id = ${sectionId}`)
          }
          return DONE
        }),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')

          let found = await db.exec(sql`SELECT keeps_content FROM sections WHERE id = ${id}`)
          let row = found.rows?.[0]
          if (row === undefined) return REFUSED('not-found')
          if (Number(row['keeps_content']) === 1) return REFUSED('keeps-content')
          let held = await db.exec(
            sql`SELECT 1 FROM links WHERE section_id = ${id} AND removed_at IS NULL LIMIT 1`,
          )
          if ((held.rows?.length ?? 0) > 0) return REFUSED('not-empty')

          await db.exec(sql`DELETE FROM sections WHERE id = ${id}`)
          return DONE
        }),
      )
    },

    update(actor, id, draft) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          if (!(await administers(db, actor))) return REFUSED('not-admin')

          let found = await db.exec(sql`SELECT 1 FROM sections WHERE id = ${id}`)
          if ((found.rows?.length ?? 0) === 0) return REFUSED('not-found')
          let clashing = await clash(db, draft, id)
          if (clashing !== null) return REFUSED(clashing)

          if (draft.keepsContent) {
            await db.exec(sql`UPDATE sections SET keeps_content = 0 WHERE id != ${id}`)
          }
          await db.exec(
            sql`UPDATE sections SET name = ${draft.name}, group_email = ${draft.groupEmail},
                keeps_content = MAX(keeps_content, ${draft.keepsContent ? 1 : 0})
              WHERE id = ${id}`,
          )
          return DONE
        }),
      )
    },
  }
}

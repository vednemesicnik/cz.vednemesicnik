import type { Database } from 'remix/data-table'
import { ne, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { administers } from './administrators.server.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { type Direction, moveOneStep } from './order.ts'
import { links, sections, type SectionsRow } from './schema.generated.ts'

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

function toSection(row: SectionsRow): Section {
  return {
    groupEmail: row.group_email,
    id: row.id,
    keepsContent: row.keeps_content,
    name: row.name,
  }
}

/* In SQL, because the builder has no `rowid` to settle two sections of one position by. */
async function inOrder(database: Database): Promise<Section[]> {
  let result = await database.exec(sql`SELECT * FROM sections ORDER BY position, rowid`)
  return readTableRows(sections, result).map(toSection)
}

/** Which unique value another section already holds, or `null`. */
async function clash(
  database: Database,
  draft: SectionDraft,
  exceptId: string,
): Promise<'duplicate-group' | 'duplicate-name' | null> {
  let others = await database
    .query(sections)
    .where(ne(sections.id, exceptId))
    .where(or({ name: draft.name }, { group_email: draft.groupEmail }))
    .all()
  for (let other of others) {
    if (other.group_email === draft.groupEmail) return 'duplicate-group'
    if (other.name === draft.name) return 'duplicate-name'
  }
  return null
}

/* Before another section gets the mark, since the index lets one row carry it. */
async function takeMark(database: Database): Promise<void> {
  await database.updateMany(sections, { keeps_content: false }, { where: { keeps_content: true } })
}

export function createSectionStore(database: Database): SectionStore {
  return {
    add(actor, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')
          let clashing = await clash(transaction, draft, '')
          if (clashing !== null) return REFUSED(clashing)

          if (draft.keepsContent) await takeMark(transaction)
          let last = await transaction.query(sections).orderBy('position', 'desc').first()
          await transaction.create(sections, {
            created_at: stamp(when),
            group_email: draft.groupEmail,
            id: newRowId(),
            keeps_content: draft.keepsContent,
            name: draft.name,
            position: (last?.position ?? 0) + 1,
          })
          return DONE
        }),
      )
    },

    async find(id) {
      let row = await database.find(sections, id)
      return row === null ? null : toSection(row)
    },

    list() {
      return inOrder(database)
    },

    move(actor, id, seen, direction) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let current = (await inOrder(transaction)).map((section) => section.id)
          let order = moveOneStep(current, seen, id, direction)
          if (order === null) return REFUSED('changed')

          for (let [index, sectionId] of order.entries()) {
            await transaction.update(sections, sectionId, { position: index + 1 })
          }
          return DONE
        }),
      )
    },

    remove(actor, id) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let section = await transaction.find(sections, id)
          if (section === null) return REFUSED('not-found')
          if (section.keeps_content) return REFUSED('keeps-content')
          let isHeld = await transaction
            .query(links)
            .where({ removed_at: null, section_id: id })
            .exists()
          if (isHeld) return REFUSED('not-empty')

          await transaction.delete(sections, id)
          return DONE
        }),
      )
    },

    update(actor, id, draft) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let section = await transaction.find(sections, id)
          if (section === null) return REFUSED('not-found')
          let clashing = await clash(transaction, draft, id)
          if (clashing !== null) return REFUSED(clashing)

          if (draft.keepsContent) await takeMark(transaction)
          await transaction.update(sections, id, {
            group_email: draft.groupEmail,
            keeps_content: section.keeps_content || draft.keepsContent,
            name: draft.name,
          })
          return DONE
        }),
      )
    },
  }
}

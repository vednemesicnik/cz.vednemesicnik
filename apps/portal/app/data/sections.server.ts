import type { Database } from 'remix/data-table'
import { ne, or, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { type MoveTarget, moveTo } from '@vednemesicnik/server-kit/order.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'
import {
  type FieldChange,
  recordSettingsChangesOf,
} from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { sectionOrderValue } from '../domain/section-order.ts'
import {
  KEEPER_SECTION_FIELD,
  SECTION_ORDER_FIELD,
  sectionGroupField,
  sectionNameField,
} from '../domain/settings-fields.ts'
import { stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { links, sections, type SectionsRow } from './schema.generated.ts'

/**
 * The sections of the overview, each opened by one Google group (`20a`, `20b`), in their order.
 *
 * At most one carries `keepsContent`: its group's members are the members of the association who
 * keep the links (product decisions 8, 20). The mark is set by a save that asks for
 * it, which takes it from the section that had it in the same transaction; a save never takes it
 * away otherwise, and the marked section cannot be removed, nor one that holds a link. A move
 * carries the order the administrator saw, and is refused when somebody changed it first.
 * Every change checks first, inside its own transaction, that the one asking still administers, and
 * goes there into the changes of Settings: which group a section had when is the record of who could
 * see it, and which section had the mark that of who could keep the links.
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
   * Moves a section in the order.
   *
   * @param seen The ids of the sections in the order the administrator saw.
   */
  move(
    actor: string,
    id: string,
    seen: readonly string[],
    to: MoveTarget,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
  remove(actor: string, id: string, when: Temporal.Instant): Promise<ChangeResult>
  update(
    actor: string,
    id: string,
    draft: SectionDraft,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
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

/**
 * Takes the mark from the section that has it, before another gets it, since the index lets one row
 * carry it. Answers that section's name, or `null` when none had it.
 */
async function takeMark(database: Database): Promise<string | null> {
  let marked = await database.findOne(sections, { where: { keeps_content: true } })
  await database.updateMany(sections, { keeps_content: false }, { where: { keeps_content: true } })
  return marked?.name ?? null
}

export function createSectionStore(database: Database): SectionStore {
  return {
    add(actor, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')
          let clashing = await clash(transaction, draft, '')
          if (clashing !== null) return REFUSED(clashing)

          let id = newRowId()
          let changes: FieldChange[] = [
            { field: sectionNameField(id), newValue: draft.name, oldValue: null },
            { field: sectionGroupField(id), newValue: draft.groupEmail, oldValue: null },
          ]
          if (draft.keepsContent) {
            let oldValue = await takeMark(transaction)
            changes.push({ field: KEEPER_SECTION_FIELD, newValue: draft.name, oldValue })
          }
          let last = await transaction.query(sections).orderBy('position', 'desc').first()
          await transaction.create(sections, {
            created_at: stamp(when),
            group_email: draft.groupEmail,
            id,
            keeps_content: draft.keepsContent,
            name: draft.name,
            position: (last?.position ?? 0) + 1,
          })
          await recordSettingsChangesOf(transaction, { actor, at: when, changes })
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

    move(actor, id, seen, to, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let listed = await inOrder(transaction)
          let current = listed.map((section) => section.id)
          let order = moveTo(current, seen, id, to)
          if (order === null) return REFUSED('changed')

          for (let [index, sectionId] of order.entries()) {
            await transaction.update(sections, sectionId, { position: index + 1 })
          }
          let names = new Map(listed.map((section) => [section.id, section.name]))
          let namesOf = (ids: readonly string[]) =>
            sectionOrderValue(ids.map((sectionId) => names.get(sectionId)!))
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [
              {
                field: SECTION_ORDER_FIELD,
                newValue: namesOf(order),
                oldValue: namesOf(current),
              },
            ],
          })
          return DONE
        }),
      )
    },

    remove(actor, id, when) {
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
          await recordSettingsChangesOf(transaction, {
            actor,
            at: when,
            changes: [{ field: sectionNameField(id), newValue: null, oldValue: section.name }],
          })
          return DONE
        }),
      )
    },

    update(actor, id, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor))) return REFUSED('not-admin')

          let section = await transaction.find(sections, id)
          if (section === null) return REFUSED('not-found')
          let clashing = await clash(transaction, draft, id)
          if (clashing !== null) return REFUSED(clashing)

          let changes: FieldChange[] = [
            { field: sectionNameField(id), newValue: draft.name, oldValue: section.name },
            {
              field: sectionGroupField(id),
              newValue: draft.groupEmail,
              oldValue: section.group_email,
            },
          ]
          if (draft.keepsContent && !section.keeps_content) {
            let oldValue = await takeMark(transaction)
            changes.push({ field: KEEPER_SECTION_FIELD, newValue: draft.name, oldValue })
          }
          await transaction.update(sections, id, {
            group_email: draft.groupEmail,
            keeps_content: section.keeps_content || draft.keepsContent,
            name: draft.name,
          })
          await recordSettingsChangesOf(transaction, { actor, at: when, changes })
          return DONE
        }),
      )
    },
  }
}

import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readRow } from '@vednemesicnik/server-kit/row-reader.server.ts'
import { recordSettingsChangesOf } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'

import { boardGroupField, boardNameField } from '../domain/settings-fields.ts'
import { stamp } from '../domain/time.ts'
import { boards, type BoardsRow } from './schema.generated.ts'

/**
 * The boards, each the tasks of one Google group (`20a`–`20c`).
 *
 * A key belongs to one board until it is deleted, three years after it was closed, since it stands in
 * the links to its tasks. A name and a group belong to one open board at most. A closed board never opens again and
 * nothing about it changes. Every change checks first, inside its own transaction, that the one
 * asking still administers, and goes there into the changes of Settings: which group a board had when
 * is the record of who could see it.
 */
export type Board = {
  addedAt: Temporal.Instant
  /** Who added it, by the name Google last gave or else by address. */
  addedBy: string
  /** When it was closed for good, or `null` while it is open. */
  closedAt: Temporal.Instant | null
  /** The group's address, lower-cased. */
  groupEmail: string
  /** Whether a task was ever added to it, also when it is deleted since. */
  hadTask: boolean
  id: string
  key: string
  name: string
}

/** What an administrator may change of a board. */
export type BoardChange = { groupEmail: string; name: string }

/** What an administrator adds a board with. */
export type BoardDraft = BoardChange & { key: string }

/** Which of the draft's values another board holds. */
export type BoardClash = 'duplicate-group' | 'duplicate-key' | 'duplicate-name'

/** Why a board did not change. */
export type BoardRefusal = BoardClash | 'closed' | 'not-admin' | 'not-found'

export type BoardResult = { ok: false; reason: BoardRefusal } | { ok: true }

export type BoardStore = {
  /** Adds a board. `actor` is the administrator's address and the `id` of their row in `people`. */
  add(
    actor: { email: string; id: string },
    draft: BoardDraft,
    when: Temporal.Instant,
  ): Promise<BoardResult>
  /** Closes an open board for good. */
  close(actor: string, key: string, when: Temporal.Instant): Promise<BoardResult>
  /** Changes the name and the group of an open board. */
  edit(
    actor: string,
    key: string,
    change: BoardChange,
    when: Temporal.Instant,
  ): Promise<BoardResult>
  findByKey(key: string): Promise<Board | null>
  /** In the order they were added, the closed ones last. */
  list(): Promise<Board[]>
}

const DONE: BoardResult = { ok: true }

function refused(reason: BoardRefusal): BoardResult {
  return { ok: false, reason }
}

function toBoard(joined: Record<string, unknown>): Board {
  let row = readRow('boards', joined)
  return {
    addedAt: row.stamp('created_at'),
    addedBy: row.optionalText('added_by_name') || row.text('added_by_email'),
    closedAt: row.optionalStamp('closed_at'),
    groupEmail: row.text('group_email'),
    hadTask: row.integer('next_number') > 1,
    id: row.text('id'),
    key: row.text('key'),
    name: row.text('name'),
  }
}

const BOARDS_WITH_PEOPLE = sql`SELECT boards.*, people.display_name AS added_by_name,
    people.email AS added_by_email
  FROM boards JOIN people ON people.id = boards.created_by`

/** Which value of the draft another board holds; a closed one holds its key alone. */
async function clash(
  database: Database,
  draft: BoardChange & { key?: string },
  exceptId: string,
): Promise<BoardClash | null> {
  let others = (await database.findMany(boards)).filter((board) => board.id !== exceptId)
  let open = others.filter((board) => board.closed_at === null)
  if (open.some((board) => board.name === draft.name)) return 'duplicate-name'
  if (others.some((board) => board.key === draft.key)) return 'duplicate-key'
  if (open.some((board) => board.group_email === draft.groupEmail)) return 'duplicate-group'
  return null
}

export function createBoardStore(database: Database): BoardStore {
  /** Runs `change` on the open board with this key, once its sender proves to administer. */
  function changeOpen(
    actor: string,
    key: string,
    change: (transaction: Database, board: BoardsRow) => Promise<BoardResult>,
  ): Promise<BoardResult> {
    return oneAtATime(database, () =>
      database.transaction(async (transaction) => {
        if (!(await administers(transaction, actor))) return refused('not-admin')
        let board = await transaction.findOne(boards, { where: { key } })
        if (board === null) return refused('not-found')
        if (board.closed_at !== null) return refused('closed')
        return change(transaction, board)
      }),
    )
  }

  return {
    add(actor, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          if (!(await administers(transaction, actor.email))) return refused('not-admin')
          let clashing = await clash(transaction, draft, '')
          if (clashing !== null) return refused(clashing)

          let id = newRowId()
          await transaction.create(boards, {
            closed_at: null,
            created_at: stamp(when),
            created_by: actor.id,
            group_email: draft.groupEmail,
            id,
            key: draft.key,
            name: draft.name,
            next_number: 1,
          })
          await recordSettingsChangesOf(transaction, {
            actor: actor.email,
            at: when,
            changes: [
              { field: boardNameField(id), newValue: draft.name, oldValue: null },
              { field: boardGroupField(id), newValue: draft.groupEmail, oldValue: null },
            ],
          })
          return DONE
        }),
      )
    },

    close(actor, key, when) {
      return changeOpen(actor, key, async (transaction, board) => {
        await transaction.update(boards, board.id, { closed_at: stamp(when) })
        await recordSettingsChangesOf(transaction, {
          actor,
          at: when,
          changes: [{ field: boardNameField(board.id), newValue: null, oldValue: board.name }],
        })
        return DONE
      })
    },

    edit(actor, key, change, when) {
      return changeOpen(actor, key, async (transaction, board) => {
        let clashing = await clash(transaction, change, board.id)
        if (clashing !== null) return refused(clashing)

        await transaction.update(boards, board.id, {
          group_email: change.groupEmail,
          name: change.name,
        })
        await recordSettingsChangesOf(transaction, {
          actor,
          at: when,
          changes: [
            { field: boardNameField(board.id), newValue: change.name, oldValue: board.name },
            {
              field: boardGroupField(board.id),
              newValue: change.groupEmail,
              oldValue: board.group_email,
            },
          ],
        })
        return DONE
      })
    },

    async findByKey(key) {
      let result = await database.exec(sql`${BOARDS_WITH_PEOPLE} WHERE boards.key = ${key}`)
      let row = result.rows?.[0]
      return row === undefined ? null : toBoard(row)
    },

    async list() {
      let result = await database.exec(
        sql`${BOARDS_WITH_PEOPLE}
          ORDER BY boards.closed_at IS NOT NULL, boards.created_at, boards.rowid`,
      )
      return (result.rows ?? []).map(toBoard)
    },
  }
}

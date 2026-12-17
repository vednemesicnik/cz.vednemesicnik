import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'

/**
 * The links of the sections and of _Pro všechny_ (`15a`–`15d`), in their order within each.
 *
 * Every change checks, inside its transaction, that the person may keep where the link is and
 * where it goes (`security.md` § Who may change what): the group of the section marked to keep
 * content is among their groups, and for a section, that section's group too. An edit and a
 * removal carry the `version` they were drawn with, a move the order it was drawn with, and either
 * is refused when somebody changed it first.
 */
export type Link = {
  description: string | null
  id: number
  /** Removed and waiting for the night, while _Vrátit_ can still clear it. */
  isRemoved: boolean
  label: string
  /** `null`: _Pro všechny_. */
  sectionId: number | null
  url: string
  version: number
}

/** What a member saves for a link. */
export type LinkDraft = {
  description: string | null
  label: string
  sectionId: number | null
  url: string
}

/** Who asks for a change: their address and the groups the membership service answered _member_ for. */
export type Keeper = { email: string; groups: readonly string[] }

export type LinkStore = {
  /** Adds a link at the end of its section. */
  add(keeper: Keeper, draft: LinkDraft, when: Temporal.Instant): Promise<ChangeResult>
  /** The link, removed or not, or `null`. */
  find(id: number): Promise<Link | null>
  /** The links that are not removed, each section's in its order. */
  list(): Promise<Link[]>
  /**
   * Moves a link one place up or down within its section.
   *
   * @param seen The ids of the section's links in the order the person saw.
   */
  move(
    keeper: Keeper,
    id: number,
    seen: readonly number[],
    direction: 'down' | 'up',
  ): Promise<ChangeResult>
  remove(keeper: Keeper, id: number, version: number, when: Temporal.Instant): Promise<ChangeResult>
  /** Clears a removal the night has not swept yet. */
  restore(keeper: Keeper, id: number, when: Temporal.Instant): Promise<ChangeResult>
  /** Deletes the links removed before `before`. Answers how many. */
  sweep(before: Temporal.Instant): Promise<number>
  /** Saves a link; a new section puts it at the end there. */
  update(
    keeper: Keeper,
    id: number,
    version: number,
    draft: LinkDraft,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
}

function toLink(row: Record<string, unknown>): Link {
  let sectionId = row['section_id']
  let description = row['description']
  return {
    description: typeof description === 'string' && description !== '' ? description : null,
    id: Number(row['id']),
    isRemoved: row['removed_at'] !== null && row['removed_at'] !== undefined,
    label: String(row['label']),
    sectionId: sectionId === null || sectionId === undefined ? null : Number(sectionId),
    url: String(row['url']),
    version: Number(row['version']),
  }
}

/**
 * Whether the keeper may change what is in `sectionId` (`null`: _Pro všechny_), read inside the
 * caller's transaction. `not-found` when the section is gone.
 */
async function mayKeep(
  database: Database,
  keeper: Keeper,
  sectionId: number | null,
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

/**
 * Whether `url` is an `https:` address with a host, as the form checks it (`security.md` § The
 * links): the store refuses anything else too, so no caller can write a `javascript:` link.
 */
export function isHttpsUrl(url: string): boolean {
  if (!URL.canParse(url)) return false
  let parsed = new URL(url)
  return parsed.protocol === 'https:' && parsed.hostname !== ''
}

async function findIn(database: Database, id: number): Promise<Link | null> {
  let result = await database.exec(sql`SELECT * FROM links WHERE id = ${id}`)
  let row = result.rows?.[0]
  return row === undefined ? null : toLink(row)
}

/* `IS` rather than `=`, so `NULL` (Pro všechny) matches itself. */
async function liveIdsOf(database: Database, sectionId: number | null): Promise<number[]> {
  let result = await database.exec(
    sql`SELECT id FROM links WHERE section_id IS ${sectionId} AND removed_at IS NULL
      ORDER BY position, id`,
  )
  return (result.rows ?? []).map((row) => Number(row['id']))
}

async function endOf(database: Database, sectionId: number | null): Promise<number> {
  let result = await database.exec(
    sql`SELECT COALESCE(MAX(position), 0) + 1 AS next FROM links WHERE section_id IS ${sectionId}`,
  )
  return Number(result.rows?.[0]?.['next'] ?? 1)
}

export function createLinkStore(database: Database): LinkStore {
  return {
    add(keeper, draft, when) {
      if (!isHttpsUrl(draft.url)) return Promise.resolve(REFUSED('invalid-url'))
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let refusal = await mayKeep(db, keeper, draft.sectionId)
          if (refusal !== null) return REFUSED(refusal)

          let position = await endOf(db, draft.sectionId)
          await db.exec(
            sql`INSERT INTO links
                (section_id, label, url, description, position, updated_by, updated_at)
              VALUES (${draft.sectionId}, ${draft.label}, ${draft.url}, ${draft.description},
                ${position}, ${keeper.email}, ${stamp(when)})`,
          )
          return DONE
        }),
      )
    },

    find(id) {
      return findIn(database, id)
    },

    async list() {
      let result = await database.exec(
        sql`SELECT * FROM links WHERE removed_at IS NULL ORDER BY position, id`,
      )
      return (result.rows ?? []).map(toLink)
    },

    move(keeper, id, seen, direction) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let link = await findIn(db, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(db, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)

          let order = await liveIdsOf(db, link.sectionId)
          let isAsSeen = order.length === seen.length && order.every((one, i) => one === seen[i])
          if (link.isRemoved || !isAsSeen) return REFUSED('changed')

          let from = order.indexOf(id)
          let to = direction === 'up' ? from - 1 : from + 1
          if (to < 0 || to >= order.length) return DONE
          order[from] = order[to]!
          order[to] = id

          for (let [index, linkId] of order.entries()) {
            await db.exec(sql`UPDATE links SET position = ${index + 1} WHERE id = ${linkId}`)
          }
          return DONE
        }),
      )
    },

    remove(keeper, id, version, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let link = await findIn(db, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(db, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)
          if (link.isRemoved || link.version !== version) return REFUSED('changed')

          await db.exec(
            sql`UPDATE links SET removed_at = ${stamp(when)}, version = version + 1,
                updated_by = ${keeper.email}, updated_at = ${stamp(when)}
              WHERE id = ${id}`,
          )
          return DONE
        }),
      )
    },

    restore(keeper, id, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let link = await findIn(db, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(db, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)
          if (!link.isRemoved) return DONE

          await db.exec(
            sql`UPDATE links SET removed_at = NULL, version = version + 1,
                updated_by = ${keeper.email}, updated_at = ${stamp(when)}
              WHERE id = ${id}`,
          )
          return DONE
        }),
      )
    },

    sweep(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(
          sql`DELETE FROM links WHERE removed_at IS NOT NULL AND removed_at < ${stamp(before)}`,
        )
        return result.affectedRows ?? 0
      })
    },

    update(keeper, id, version, draft, when) {
      if (!isHttpsUrl(draft.url)) return Promise.resolve(REFUSED('invalid-url'))
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let link = await findIn(db, id)
          if (link === null) return REFUSED('not-found')
          let refusal =
            (await mayKeep(db, keeper, link.sectionId)) ??
            (await mayKeep(db, keeper, draft.sectionId))
          if (refusal !== null) return REFUSED(refusal)
          if (link.isRemoved || link.version !== version) return REFUSED('changed')

          let isMoved = link.sectionId !== draft.sectionId
          await db.exec(
            sql`UPDATE links SET section_id = ${draft.sectionId}, label = ${draft.label},
                url = ${draft.url}, description = ${draft.description},
                position = COALESCE(${isMoved ? await endOf(db, draft.sectionId) : null}, position),
                version = version + 1, updated_by = ${keeper.email}, updated_at = ${stamp(when)}
              WHERE id = ${id}`,
          )
          return DONE
        }),
      )
    },
  }
}

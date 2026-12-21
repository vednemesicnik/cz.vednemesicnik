import type { Database } from 'remix/data-table'
import { lt, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'
import { readTableRows } from '@vednemesicnik/server-kit/row-reader.server.ts'

import { stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { type Keeper, mayKeep } from './keeper.server.ts'
import { type Direction, moveOneStep } from './order.ts'
import { links, type LinksRow } from './schema.generated.ts'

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
  id: string
  /** Removed and waiting for the night, while _Vrátit_ can still clear it. */
  isRemoved: boolean
  label: string
  /** `null`: _Pro všechny_. */
  sectionId: string | null
  url: string
  version: number
}

/** What a member saves for a link. */
export type LinkDraft = {
  description: string | null
  label: string
  sectionId: string | null
  url: string
}

export type LinkStore = {
  /** Adds a link at the end of its section. */
  add(keeper: Keeper, draft: LinkDraft, when: Temporal.Instant): Promise<ChangeResult>
  /** The link, removed or not, or `null`. */
  find(id: string): Promise<Link | null>
  /** The links that are not removed, each section's in its order. */
  list(): Promise<Link[]>
  /**
   * Moves a link one place up or down within its section.
   *
   * @param seen The ids of the section's links in the order the person saw.
   */
  move(
    keeper: Keeper,
    id: string,
    seen: readonly string[],
    direction: Direction,
  ): Promise<ChangeResult>
  remove(keeper: Keeper, id: string, version: number, when: Temporal.Instant): Promise<ChangeResult>
  /** Clears a removal the night has not swept yet. */
  restore(keeper: Keeper, id: string, when: Temporal.Instant): Promise<ChangeResult>
  /** Deletes the links removed before `before`. Answers how many. */
  sweep(before: Temporal.Instant): Promise<number>
  /** Saves a link; a new section puts it at the end there. */
  update(
    keeper: Keeper,
    id: string,
    version: number,
    draft: LinkDraft,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
}

function toLink(row: LinksRow): Link {
  return {
    description: row.description === '' ? null : row.description,
    id: row.id,
    isRemoved: row.removed_at !== null,
    label: row.label,
    sectionId: row.section_id,
    url: row.url,
    version: row.version,
  }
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

async function findIn(database: Database, id: string): Promise<Link | null> {
  let row = await database.find(links, id)
  return row === null ? null : toLink(row)
}

/*
 * The links not removed, each section's in its order. In SQL, because the builder has no `rowid`:
 * a restored link can come back to a position another one took meanwhile, and the older goes first.
 */
async function liveLinks(database: Database): Promise<Link[]> {
  let result = await database.exec(
    sql`SELECT * FROM links WHERE removed_at IS NULL ORDER BY position, rowid`,
  )
  return readTableRows(links, result).map(toLink)
}

async function liveIdsOf(database: Database, sectionId: string | null): Promise<string[]> {
  return (await liveLinks(database))
    .filter((link) => link.sectionId === sectionId)
    .map(({ id }) => id)
}

/* The removed ones count too, since one restored comes back to its position. */
async function endOf(database: Database, sectionId: string | null): Promise<number> {
  let last = await database.findOne(links, {
    orderBy: ['position', 'desc'],
    where: { section_id: sectionId },
  })
  return (last?.position ?? 0) + 1
}

export function createLinkStore(database: Database): LinkStore {
  return {
    add(keeper, draft, when) {
      if (!isHttpsUrl(draft.url)) return Promise.resolve(REFUSED('invalid-url'))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let refusal = await mayKeep(transaction, keeper, draft.sectionId)
          if (refusal !== null) return REFUSED(refusal)

          await transaction.create(links, {
            description: draft.description,
            id: newRowId(),
            label: draft.label,
            position: await endOf(transaction, draft.sectionId),
            section_id: draft.sectionId,
            updated_at: stamp(when),
            updated_by: keeper.email,
            url: draft.url,
          })
          return DONE
        }),
      )
    },

    find(id) {
      return findIn(database, id)
    },

    list() {
      return liveLinks(database)
    },

    move(keeper, id, seen, direction) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let link = await findIn(transaction, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(transaction, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)

          let order = moveOneStep(await liveIdsOf(transaction, link.sectionId), seen, id, direction)
          if (link.isRemoved || order === null) return REFUSED('changed')

          for (let [index, linkId] of order.entries()) {
            await transaction.update(links, linkId, { position: index + 1 })
          }
          return DONE
        }),
      )
    },

    remove(keeper, id, version, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let link = await findIn(transaction, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(transaction, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)
          if (link.isRemoved || link.version !== version) return REFUSED('changed')

          await transaction.update(links, id, {
            removed_at: stamp(when),
            updated_at: stamp(when),
            updated_by: keeper.email,
            version: link.version + 1,
          })
          return DONE
        }),
      )
    },

    restore(keeper, id, when) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let link = await findIn(transaction, id)
          if (link === null) return REFUSED('not-found')
          let refusal = await mayKeep(transaction, keeper, link.sectionId)
          if (refusal !== null) return REFUSED(refusal)
          if (!link.isRemoved) return DONE

          await transaction.update(links, id, {
            removed_at: null,
            updated_at: stamp(when),
            updated_by: keeper.email,
            version: link.version + 1,
          })
          return DONE
        }),
      )
    },

    sweep(before) {
      return oneAtATime(database, async () => {
        let removedBefore = lt(links.removed_at, stamp(before))
        return (await database.deleteMany(links, { where: removedBefore })).affectedRows
      })
    },

    update(keeper, id, version, draft, when) {
      if (!isHttpsUrl(draft.url)) return Promise.resolve(REFUSED('invalid-url'))
      return oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let link = await findIn(transaction, id)
          if (link === null) return REFUSED('not-found')
          let refusal =
            (await mayKeep(transaction, keeper, link.sectionId)) ??
            (await mayKeep(transaction, keeper, draft.sectionId))
          if (refusal !== null) return REFUSED(refusal)
          if (link.isRemoved || link.version !== version) return REFUSED('changed')

          let isMoved = link.sectionId !== draft.sectionId
          await transaction.update(links, id, {
            description: draft.description,
            label: draft.label,
            section_id: draft.sectionId,
            updated_at: stamp(when),
            updated_by: keeper.email,
            url: draft.url,
            version: link.version + 1,
            ...(isMoved ? { position: await endOf(transaction, draft.sectionId) } : {}),
          })
          return DONE
        }),
      )
    },
  }
}

import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { parseStamp, stamp } from '../domain/time.ts'
import { type ChangeResult, DONE, REFUSED } from './change-result.ts'
import { type Keeper, mayKeep } from './keeper.server.ts'

/**
 * The guides (`12a`–`13e`): a section's, or shared when `sectionId` is `null` (product decision
 * 10). Every change checks, inside its transaction, that the person may keep where the guide is and
 * where it goes (`security.md` § Who may change what), and writes its event in the same
 * transaction, so the history never falls behind what it records.
 */
export type GuideSummary = {
  id: string
  /** Readable, set when the guide is created and never changed. */
  key: string
  /** `null`: shared, under _Pro všechny_. */
  sectionId: string | null
  title: string
  /** Who changed it last, by address, and the name Google gave them, when the portal knows it. */
  updatedBy: { email: string; name: string | null }
  updatedAt: Temporal.Instant
}

export type Guide = GuideSummary & {
  /** The Markdown as written; rendered on every read. */
  body: string
  /** Raised by every save; a form carries the one it was drawn with. */
  version: number
}

/** What happened to a guide (decision 17): who, when and what kind, never its text. */
export type GuideEventKind = 'created' | 'edited' | 'imported' | 'moved' | 'shared' | 'unshared'

export type GuideEvent = {
  actor: { email: string; name: string | null }
  at: Temporal.Instant
  kind: GuideEventKind
}

/** What a member saves for a guide. */
export type GuideDraft = { body: string; sectionId: string | null; title: string }

export type GuideStore = {
  /** Adds a guide under `key`; `key-taken` when a guide already has it. */
  create(
    keeper: Keeper,
    key: string,
    draft: GuideDraft,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
  /** The guide under `key`, or `null`. */
  find(key: string): Promise<Guide | null>
  /** The guide's events, the latest first. */
  history(id: string): Promise<GuideEvent[]>
  /** Every guide, by title. */
  list(): Promise<GuideSummary[]>
  /** Deletes the guide and, by the cascade, its history (decision 13). */
  remove(keeper: Keeper, id: string): Promise<ChangeResult>
  /** Deletes the events older than `before`. Answers how many. */
  sweepEvents(before: Temporal.Instant): Promise<number>
  /**
   * Saves a guide on the version the form was drawn with; `changed` when somebody saved first
   * (decision 12). A save that changes nothing writes nothing.
   */
  update(
    keeper: Keeper,
    id: string,
    version: number,
    draft: GuideDraft,
    when: Temporal.Instant,
  ): Promise<ChangeResult>
}

const SELECT_GUIDE = sql`SELECT guides.*, people.display_name AS updated_by_name
  FROM guides LEFT JOIN people ON people.email = guides.updated_by`

function optionalText(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null
}

function toSummary(row: Record<string, unknown>): GuideSummary {
  let sectionId = row['section_id']
  return {
    id: String(row['id']),
    key: String(row['key']),
    sectionId: sectionId === null || sectionId === undefined ? null : String(sectionId),
    title: String(row['title']),
    updatedAt: parseStamp(row['updated_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    updatedBy: { email: String(row['updated_by']), name: optionalText(row['updated_by_name']) },
  }
}

function toGuide(row: Record<string, unknown>): Guide {
  return { ...toSummary(row), body: String(row['body']), version: Number(row['version']) }
}

async function findIn(database: Database, key: string): Promise<Guide | null> {
  let result = await database.exec(sql`${SELECT_GUIDE} WHERE guides.key = ${key}`)
  let row = result.rows?.[0]
  return row === undefined ? null : toGuide(row)
}

async function findById(database: Database, id: string): Promise<Guide | null> {
  let result = await database.exec(sql`${SELECT_GUIDE} WHERE guides.id = ${id}`)
  let row = result.rows?.[0]
  return row === undefined ? null : toGuide(row)
}

/** The events a save writes: `edited` for its text, and what the change of its place was. */
export function eventsOf(guide: Guide, draft: GuideDraft): GuideEventKind[] {
  let kinds: GuideEventKind[] = []
  if (guide.title !== draft.title || guide.body !== draft.body) kinds.push('edited')
  if (guide.sectionId !== draft.sectionId) {
    if (draft.sectionId === null) kinds.push('shared')
    else if (guide.sectionId === null) kinds.push('unshared')
    else kinds.push('moved')
  }
  return kinds
}

async function record(
  database: Database,
  guideId: string,
  kind: GuideEventKind,
  keeper: Keeper,
  when: Temporal.Instant,
): Promise<void> {
  await database.exec(
    sql`INSERT INTO guide_events (id, guide_id, kind, actor_email, at)
      VALUES (${newRowId()}, ${guideId}, ${kind}, ${keeper.email}, ${stamp(when)})`,
  )
}

export function createGuideStore(database: Database): GuideStore {
  return {
    create(keeper, key, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let refusal = await mayKeep(db, keeper, draft.sectionId)
          if (refusal !== null) return REFUSED(refusal)
          if ((await findIn(db, key)) !== null) return REFUSED('key-taken')

          let id = newRowId()
          await db.exec(
            sql`INSERT INTO guides
                (id, key, title, body, section_id, created_at, updated_by, updated_at)
              VALUES (${id}, ${key}, ${draft.title}, ${draft.body}, ${draft.sectionId},
                ${stamp(when)}, ${keeper.email}, ${stamp(when)})`,
          )
          await record(db, id, 'created', keeper, when)
          return DONE
        }),
      )
    },

    find(key) {
      return findIn(database, key)
    },

    async history(id) {
      let result = await database.exec(
        sql`SELECT guide_events.*, people.display_name AS actor_name
          FROM guide_events LEFT JOIN people ON people.email = guide_events.actor_email
          WHERE guide_id = ${id} ORDER BY at DESC, guide_events.rowid DESC`,
      )
      return (result.rows ?? []).map((row) => ({
        actor: { email: String(row['actor_email']), name: optionalText(row['actor_name']) },
        at: parseStamp(row['at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
        kind: String(row['kind']) as GuideEventKind,
      }))
    },

    async list() {
      let result = await database.exec(sql`${SELECT_GUIDE} ORDER BY guides.title, guides.rowid`)
      return (result.rows ?? []).map(toSummary)
    },

    remove(keeper, id) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let guide = await findById(db, id)
          if (guide === null) return REFUSED('not-found')
          let refusal = await mayKeep(db, keeper, guide.sectionId)
          if (refusal !== null) return REFUSED(refusal)

          await db.exec(sql`DELETE FROM guides WHERE id = ${id}`)
          return DONE
        }),
      )
    },

    sweepEvents(before) {
      return oneAtATime(database, async () => {
        let result = await database.exec(sql`DELETE FROM guide_events WHERE at < ${stamp(before)}`)
        return result.affectedRows ?? 0
      })
    },

    update(keeper, id, version, draft, when) {
      return oneAtATime(database, () =>
        database.transaction(async (db) => {
          let guide = await findById(db, id)
          if (guide === null) return REFUSED('not-found')
          let refusal =
            (await mayKeep(db, keeper, guide.sectionId)) ??
            (await mayKeep(db, keeper, draft.sectionId))
          if (refusal !== null) return REFUSED(refusal)
          if (guide.version !== version) return REFUSED('changed')

          let kinds = eventsOf(guide, draft)
          if (kinds.length === 0) return DONE

          let updated = await db.exec(
            sql`UPDATE guides SET title = ${draft.title}, body = ${draft.body},
                section_id = ${draft.sectionId}, version = version + 1,
                updated_by = ${keeper.email}, updated_at = ${stamp(when)}
              WHERE id = ${id} AND version = ${version}`,
          )
          if ((updated.affectedRows ?? 0) === 0) return REFUSED('changed')
          for (let kind of kinds) await record(db, id, kind, keeper, when)
          return DONE
        }),
      )
    },
  }
}

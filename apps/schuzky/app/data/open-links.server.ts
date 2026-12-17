import { randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { parseStamp, stamp } from '../domain/time.ts'
import { stateIn } from './meeting-moves.server.ts'

/**
 * A meeting's open link, `/m/{key}/o/{token}` (`17a`, `17b`, `security.md` § The open link): one
 * link a group chat is given, at most one holding per meeting, its key kept in plain so the
 * organiser can copy it again. Turning it on, issuing a new one and turning it off are the
 * organiser's; a signed-in member joins through it here.
 */

/** The link that holds, as the organiser's block draws it. */
export type OpenLink = { createdAt: Temporal.Instant; id: string; key: string }

/** A key on a meeting's address, as the link's page finds it. */
export type FoundOpenLink =
  | { status: 'open' }
  /** Turned off: no newer link of the meeting. */
  | { status: 'off' }
  /** Replaced by a newer link of the meeting. */
  | { status: 'replaced' }

export type OpenResult = { link: OpenLink; status: 'already' | 'opened' }

/**
 * `done` wrote; `changed` found another link holding than the one the dialog showed, so nothing
 * was written (`17b`, a second tab); `off` found none holding.
 */
export type ChangeResult = 'changed' | 'done' | 'off'

/**
 * `joined` added the member; `invited` found them invited already; `full` found 60 invitees;
 * `closed` found the link no longer holding or the voting over.
 */
export type JoinResult = 'closed' | 'full' | 'invited' | 'joined'

export type OpenLinkStore = {
  /**
   * Looks a key up on one meeting's address: a key of another meeting is unknown, `null`.
   */
  find(meetingKey: string, key: string): Promise<FoundOpenLink | null>
  /**
   * A signed-in member joins through the link: invited as a domain person, `arrived_via =
   * 'open-link'`, the 60 invitees counted in the same transaction (`17g`).
   */
  join(member: {
    at: Temporal.Instant
    email: string
    key: string
    meetingKey: string
    name: string | null
  }): Promise<JoinResult>
  /**
   * Turns the link on (`17a`): a new key unless one holds, which a second tab finds as
   * `already` with nothing written. `areVotesVisible: false`, the dialog's choice left unchecked,
   * hides the others' votes in the same transaction; the dialog offers the choice only while
   * they are visible, so nothing here shows them again.
   */
  open(change: {
    areVotesVisible?: boolean
    at: Temporal.Instant
    meetingKey: string
  }): Promise<OpenResult>
  /** _Vydat nový odkaz_: the link the dialog showed revoked and a new one in its place. */
  reissue(change: {
    at: Temporal.Instant
    meetingKey: string
    replacing: string
  }): Promise<ChangeResult>
  /** _Vypnout odkaz_: the link the dialog showed revoked, and none in its place. */
  turnOff(change: {
    at: Temporal.Instant
    meetingKey: string
    replacing: string
  }): Promise<ChangeResult>
}

/* 32 random bytes as base64url, which is 43 characters. */
const KEY = /^[A-Za-z0-9_-]{43}$/

/** A new link's key: 32 random bytes. */
function newKey(): string {
  return randomBytes(32).toString('base64url')
}

/** The link of a meeting that holds, if one does. */
export async function holdingLink(
  database: Database,
  meetingKey: string,
): Promise<OpenLink | null> {
  let found = await database.exec(
    sql`SELECT id, key, created_at FROM open_links
      WHERE meeting_key = ${meetingKey} AND revoked_at IS NULL`,
  )
  let row = found.rows?.[0]
  if (row === undefined) return null
  return {
    createdAt: parseStamp(row['created_at']) ?? Temporal.Instant.fromEpochMilliseconds(0),
    id: String(row['id']),
    key: String(row['key']),
  }
}

/**
 * A key on one meeting's address, inside the caller's transaction if it has one: its row's id
 * and whether it holds, `null` for a key of no link of this meeting.
 */
export async function findLink(
  database: Database,
  meetingKey: string,
  key: string,
): Promise<(FoundOpenLink & { id: string }) | null> {
  if (!KEY.test(key)) return null
  let found = await database.exec(
    sql`SELECT id, revoked_at FROM open_links WHERE key = ${key} AND meeting_key = ${meetingKey}`,
  )
  let row = found.rows?.[0]
  if (row === undefined) return null
  let id = String(row['id'])
  if (row['revoked_at'] === null) return { id, status: 'open' }
  return { id, status: (await isReplaced(database, meetingKey, id)) ? 'replaced' : 'off' }
}

/** Whether a revoked link has a newer one: replaced, rather than turned off. */
export async function isReplaced(
  database: Database,
  meetingKey: string,
  linkId: string,
): Promise<boolean> {
  let newer = await database.exec(
    sql`SELECT 1 FROM open_links
      WHERE meeting_key = ${meetingKey}
        AND rowid > (SELECT rowid FROM open_links WHERE id = ${linkId})
      LIMIT 1`,
  )
  return (newer.rows ?? []).length > 0
}

/** Stores a new link for the meeting; the caller has made sure none holds. */
export async function insertLink(
  database: Database,
  meetingKey: string,
  at: Temporal.Instant,
): Promise<OpenLink> {
  let id = newRowId()
  let key = newKey()
  await database.exec(
    sql`INSERT INTO open_links (id, meeting_key, key, created_at)
      VALUES (${id}, ${meetingKey}, ${key}, ${stamp(at)})`,
  )
  return { createdAt: at, id, key }
}

export function createOpenLinkStore(database: Database): OpenLinkStore {
  /** Revokes the link the dialog showed, if it is the one holding. */
  async function revoke(
    db: Database,
    meetingKey: string,
    replacing: string,
    at: Temporal.Instant,
  ): Promise<ChangeResult> {
    let holding = await holdingLink(db, meetingKey)
    if (holding === null) return 'off'
    if (holding.id !== replacing) return 'changed'
    await db.exec(sql`UPDATE open_links SET revoked_at = ${stamp(at)} WHERE id = ${holding.id}`)
    return 'done'
  }

  return {
    async find(meetingKey, key) {
      let found = await findLink(database, meetingKey, key)
      return found === null ? null : { status: found.status }
    },

    join({ at, email, key, meetingKey, name }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<JoinResult> => {
          if ((await stateIn(db, meetingKey, at)) !== 'voting') return 'closed'
          let holding = await holdingLink(db, meetingKey)
          if (holding === null || holding.key !== key) return 'closed'

          let invited = await db.exec(
            sql`SELECT 1 FROM invitees WHERE meeting_key = ${meetingKey} AND email = ${email}`,
          )
          if ((invited.rows ?? []).length > 0) return 'invited'
          let counted = await db.exec(
            sql`SELECT COUNT(*) AS n FROM invitees WHERE meeting_key = ${meetingKey}`,
          )
          if (Number(counted.rows?.[0]?.['n'] ?? 0) >= MAX_INVITEES) return 'full'

          /* A domain name replaces the one kept, as when a meeting is created. */
          await db.exec(
            sql`INSERT INTO people (email, name, kind) VALUES (${email}, ${name}, 'domain')
              ON CONFLICT (email) DO UPDATE SET
                kind = 'domain',
                name = COALESCE(excluded.name, people.name)`,
          )
          await db.exec(
            sql`INSERT INTO invitees (id, meeting_key, email, arrived_via)
              VALUES (${newRowId()}, ${meetingKey}, ${email}, 'open-link')`,
          )
          return 'joined'
        }),
      )
    },

    open({ areVotesVisible, at, meetingKey }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<OpenResult> => {
          let holding = await holdingLink(db, meetingKey)
          if (holding !== null) return { link: holding, status: 'already' }

          if (areVotesVisible === false) {
            await db.exec(sql`UPDATE meetings SET are_votes_visible = 0 WHERE key = ${meetingKey}`)
          }
          return { link: await insertLink(db, meetingKey, at), status: 'opened' }
        }),
      )
    },

    reissue({ at, meetingKey, replacing }) {
      return oneAtATime(database, () =>
        database.transaction(async (db): Promise<ChangeResult> => {
          let result = await revoke(db, meetingKey, replacing, at)
          /* The old row is revoked first, so the index of one holding link never sees two. */
          if (result === 'done') await insertLink(db, meetingKey, at)
          return result
        }),
      )
    },

    turnOff({ at, meetingKey, replacing }) {
      return oneAtATime(database, () =>
        database.transaction((db) => revoke(db, meetingKey, replacing, at)),
      )
    },
  }
}

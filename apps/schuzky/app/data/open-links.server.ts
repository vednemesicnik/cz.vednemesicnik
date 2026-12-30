import { randomBytes } from 'node:crypto'
import type { Database } from 'remix/data-table'
import { and, eq, isNull, sql } from 'remix/data-table'
import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

import { MAX_INVITEES } from '../domain/public/invitees.ts'
import { stamp } from '../domain/time.ts'
import { stateIn } from './meeting-moves.server.ts'
import { keepInvitedPerson } from './invited-people.server.ts'
import { invitees, meetings, openLinks } from './schema.generated.ts'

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
  let row = await database.findOne(openLinks, {
    where: and(eq(openLinks.meeting_key, meetingKey), isNull(openLinks.revoked_at)),
  })
  if (row === null) return null
  return { createdAt: Temporal.Instant.from(row.created_at), id: row.id, key: row.key }
}

/** The ids of every link the meeting has had, revoked or not. */
export async function linkIdsOf(database: Database, meetingKey: string): Promise<string[]> {
  let rows = await database.findMany(openLinks, { where: { meeting_key: meetingKey } })
  return rows.map((row) => row.id)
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
  let row = await database.findOne(openLinks, { where: { key, meeting_key: meetingKey } })
  if (row === null) return null
  let { id } = row
  if (row.revoked_at === null) return { id, status: 'open' }
  return { id, status: (await isReplaced(database, meetingKey, id)) ? 'replaced' : 'off' }
}

/** Whether a revoked link has a newer one: replaced, rather than turned off. */
export async function isReplaced(
  database: Database,
  meetingKey: string,
  linkId: string,
): Promise<boolean> {
  /* In SQL, because the builder has no `rowid`, the only order of the links. */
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
  await database.create(openLinks, { created_at: stamp(at), id, key, meeting_key: meetingKey })
  return { createdAt: at, id, key }
}

export function createOpenLinkStore(database: Database): OpenLinkStore {
  /** Revokes the link the dialog showed, if it is the one holding. */
  async function revoke(
    transaction: Database,
    meetingKey: string,
    replacing: string,
    at: Temporal.Instant,
  ): Promise<ChangeResult> {
    let holding = await holdingLink(transaction, meetingKey)
    if (holding === null) return 'off'
    if (holding.id !== replacing) return 'changed'
    await transaction.update(openLinks, holding.id, { revoked_at: stamp(at) })
    return 'done'
  }

  return {
    async find(meetingKey, key) {
      let found = await findLink(database, meetingKey, key)
      return found === null ? null : { status: found.status }
    },

    join({ at, email, key, meetingKey, name }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<JoinResult> => {
          if ((await stateIn(transaction, meetingKey, at)) !== 'voting') return 'closed'
          let holding = await holdingLink(transaction, meetingKey)
          if (holding === null || holding.key !== key) return 'closed'

          let invited = await transaction.findMany(invitees, { where: { meeting_key: meetingKey } })
          if (invited.some((invitee) => invitee.email === email)) return 'invited'
          if (invited.length >= MAX_INVITEES) return 'full'

          await keepInvitedPerson(transaction, { email, kind: 'domain', name })
          await transaction.create(invitees, {
            arrived_via: 'open-link',
            email,
            id: newRowId(),
            meeting_key: meetingKey,
          })
          return 'joined'
        }),
      )
    },

    open({ areVotesVisible, at, meetingKey }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<OpenResult> => {
          let holding = await holdingLink(transaction, meetingKey)
          if (holding !== null) return { link: holding, status: 'already' }

          if (areVotesVisible === false) {
            await transaction.update(meetings, { key: meetingKey }, { are_votes_visible: false })
          }
          return { link: await insertLink(transaction, meetingKey, at), status: 'opened' }
        }),
      )
    },

    reissue({ at, meetingKey, replacing }) {
      return oneAtATime(database, () =>
        database.transaction(async (transaction): Promise<ChangeResult> => {
          let result = await revoke(transaction, meetingKey, replacing, at)
          /* The old row is revoked first, so the index of one holding link never sees two. */
          if (result === 'done') await insertLink(transaction, meetingKey, at)
          return result
        }),
      )
    },

    turnOff({ at, meetingKey, replacing }) {
      return oneAtATime(database, () =>
        database.transaction((transaction) => revoke(transaction, meetingKey, replacing, at)),
      )
    },
  }
}

import type { Database } from 'remix/data-table'
import { rawSql, sql } from 'remix/data-table'

import { oneAtATime } from '../database.server.ts'
import { ignoreErrors, type ReportError } from '../report.ts'
import { readRow, type RowReader } from '../row-reader.server.ts'
import { recordSettingsChangesOf } from '../settings-changes/settings-changes.server.ts'
import { stamp } from '../stamp.ts'
import { decryptToken, encryptToken } from './token-cipher.server.ts'

export type AccountState =
  | { status: 'not-connected' }
  | { connectedAt: Temporal.Instant; email: string; status: 'connected' | 'disconnected' }

export type AccountConnection = {
  at: Temporal.Instant
  /** The address of the person who connected it. */
  by: string
  email: string
  refreshToken: string
}

export type AccountStore = {
  /** Stores the account, replacing an earlier token and clearing _Odpojeno_. */
  connect(connection: AccountConnection): Promise<void>
  /** Marks a connected account _Odpojeno_; one that already is keeps its first time. */
  markDisconnected(when: Temporal.Instant): Promise<void>
  /**
   * The token of a connected account, or `null`. A token that no longer decrypts — the key was
   * changed — is as good as revoked: the account is marked disconnected, so the screens ask for
   * it to be connected again instead of failing on every action.
   */
  refreshToken(when: Temporal.Instant): Promise<string | null>
  state(): Promise<AccountState>
}

export type AccountStoreOptions = {
  /** The part of the app the account belongs to: the log line's prefix and the report's area. */
  area: string
  /**
   * The field a connection is recorded under in `settings_changes`. Left out by an app that keeps no
   * record of its Settings.
   */
  changeField?: string
  /** Encrypts the refresh token (`accountTokenKey()`). */
  key: Buffer
  /**
   * The host's error tracking: a token that does not decrypt means the deployment's key changed,
   * which no retry mends.
   */
  reportError?: ReportError
  /** The app's table, a constant of its own: the name goes into the SQL as it is. */
  table: string
}

/**
 * The Google account an app works as, and its refresh token, as the one row of the app's table:
 *
 * ```sql
 * CREATE TABLE app_account (
 *   id INTEGER PRIMARY KEY CHECK (id = 1),
 *   email TEXT NOT NULL, refresh_token TEXT NOT NULL,
 *   connected_at TEXT NOT NULL, connected_by TEXT NOT NULL, disconnected_at TEXT
 * ) STRICT;
 * ```
 *
 * The token is kept encrypted and leaves this module only through `refreshToken()`, for the
 * exchange in `access-token.server.ts`.
 */
export function createAccountStore(
  database: Database,
  { area, changeField, key, reportError = ignoreErrors, table }: AccountStoreOptions,
): AccountStore {
  let account = rawSql(table)

  async function read(from: Database = database): Promise<RowReader | null> {
    let result = await from.exec(sql`SELECT * FROM ${account} WHERE id = 1`)
    let row = result.rows?.[0]
    return row === undefined ? null : readRow(table, row)
  }

  /* Only whether the time is there: nothing asks when. */
  function isDisconnected(current: RowReader): boolean {
    return current.optionalText('disconnected_at') !== null
  }

  /* An account Google stopped accepting counts as none, so connecting it again is a change. */
  async function connectedEmail(transaction: Database): Promise<string | null> {
    let current = await read(transaction)
    return current === null || isDisconnected(current) ? null : current.text('email')
  }

  async function markDisconnected(when: Temporal.Instant): Promise<void> {
    await oneAtATime(database, () =>
      database.exec(
        sql`UPDATE ${account} SET disconnected_at = ${stamp(when)} WHERE id = 1 AND disconnected_at IS NULL`,
      ),
    )
  }

  return {
    async connect({ at, by, email, refreshToken }) {
      let ciphertext = encryptToken(refreshToken, key)
      await oneAtATime(database, () =>
        database.transaction(async (transaction) => {
          let oldValue = changeField === undefined ? null : await connectedEmail(transaction)
          await transaction.exec(
            sql`INSERT INTO ${account} (id, email, refresh_token, connected_at, connected_by, disconnected_at)
              VALUES (1, ${email}, ${ciphertext}, ${stamp(at)}, ${by}, NULL)
              ON CONFLICT (id) DO UPDATE SET
                email = excluded.email,
                refresh_token = excluded.refresh_token,
                connected_at = excluded.connected_at,
                connected_by = excluded.connected_by,
                disconnected_at = NULL`,
          )
          if (changeField === undefined) return
          await recordSettingsChangesOf(transaction, {
            actor: by,
            at,
            changes: [{ field: changeField, newValue: email, oldValue }],
          })
        }),
      )
    },

    markDisconnected,

    async refreshToken(when) {
      let current = await read()
      if (current === null || isDisconnected(current)) return null

      /* Read outside the `try`: a row of the wrong shape is a fault of the app's and no reason to
         disconnect the account. */
      let ciphertext = current.text('refresh_token')
      try {
        return decryptToken(ciphertext, key)
      } catch (error) {
        console.error(
          `[${area}] the stored token does not decrypt; marking the account disconnected`,
        )
        reportError(error, area)
        await markDisconnected(when)
        return null
      }
    },

    async state() {
      let current = await read()
      if (current === null) return { status: 'not-connected' }

      return {
        connectedAt: current.stamp('connected_at'),
        email: current.text('email'),
        status: isDisconnected(current) ? 'disconnected' : 'connected',
      }
    },
  }
}

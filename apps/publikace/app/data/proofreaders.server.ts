import type { Database } from 'remix/data-table'

import { oneAtATime } from '@vednemesicnik/server-kit/database.server.ts'

import { stamp } from '../domain/time.ts'
import { proofreaders } from './schema.generated.ts'

/**
 * The proofreaders' address in Nastavení › Korektura (`14a`, `14f`): one address, an account or a
 * Google group, where the morning digest goes. It is set once and then only changed; nothing
 * clears it, because without it the digest would quietly stop (`14f`).
 */
export type ProofreadersAddress = {
  changedAt: Temporal.Instant
  changedByEmail: string
  email: string
}

export type ProofreadersStore = {
  /** The address, or `null` until somebody first sets it. */
  find(): Promise<ProofreadersAddress | null>
  /** Sets the address, or changes it, as that administrator. */
  save(email: string, by: string, at: Temporal.Instant): Promise<void>
}

export function createProofreadersStore(database: Database): ProofreadersStore {
  return {
    async find() {
      let row = await database.find(proofreaders, 1)
      if (row === null) return null
      return {
        changedAt: Temporal.Instant.from(row.changed_at),
        changedByEmail: row.changed_by_email,
        email: row.email,
      }
    },

    save(email, by, at) {
      return oneAtATime(database, async () => {
        await database
          .query(proofreaders)
          .upsert({ changed_at: stamp(at), changed_by_email: by, email, id: 1 })
      })
    },
  }
}

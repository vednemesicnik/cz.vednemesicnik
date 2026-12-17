import type { Database } from 'remix/data-table'
import {
  createLimitStore as createKitLimitStore,
  type LimitStore as KitLimitStore,
} from '@vednemesicnik/server-kit/limits.server.ts'

export type { Limit } from '@vednemesicnik/server-kit/limits.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

/**
 * The limits of _Poslat odkaz znovu_ (`security.md` § Guests and their links): `link-address`
 * per meeting and typed address, `link-client` per client IP; and of the open link's form
 * (§ The open link): `open-client` per client IP, its other limits counted where its rows are
 * written. A row lives an hour, the longest window, and goes with the hourly sweep after it
 * (`jobs/limit-sweep.server.ts`).
 */
export type LimitKind = 'link-address' | 'link-client' | 'open-client'

export type LimitStore = KitLimitStore<LimitKind>

export function createLimitStore(database: Database): LimitStore {
  return createKitLimitStore<LimitKind>(database, { newId: newRowId })
}

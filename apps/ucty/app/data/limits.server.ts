import type { Database } from 'remix/data-table'
import {
  createLimitStore as createKitLimitStore,
  type LimitStore as KitLimitStore,
} from '@vednemesicnik/server-kit/limits.server.ts'
import { newRowId } from '@vednemesicnik/server-kit/row-id.server.ts'

export { type Limit, WHOLE_APP } from '@vednemesicnik/server-kit/limits.server.ts'

/**
 * The public page's limits (product § Limits): a form from an IP address, a code to a contact
 * address, an e-mail started under the daily cap. Kept 24 hours by the hourly sweep.
 */
export type LimitKind = 'code' | 'form' | 'public_mail'

export type LimitStore = KitLimitStore<LimitKind>

export function createLimitStore(database: Database): LimitStore {
  return createKitLimitStore<LimitKind>(database, { newId: newRowId })
}

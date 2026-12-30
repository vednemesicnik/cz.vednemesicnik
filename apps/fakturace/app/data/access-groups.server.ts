import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import {
  createListedGroupStore,
  type ListedGroup,
  type ListedGroupStore,
} from '@vednemesicnik/server-kit/sign-in/listed-groups.server.ts'
import { type Database, getTableName } from 'remix/data-table'

import { accessGroups } from './schema.generated.ts'

/** A Google group whose members work with invoices and customers. */
export type AccessGroup = ListedGroup

export type AccessGroupStore = ListedGroupStore

/** The groups an administrator lists in Settings › _Přístup_ (`9a`). */
export function createAccessGroupStore(database: Database): AccessGroupStore {
  return createListedGroupStore(database, {
    changeField: 'access-group',
    isAdministrator: administers,
    table: getTableName(accessGroups),
  })
}

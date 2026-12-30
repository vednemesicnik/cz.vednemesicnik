import type { Database } from 'remix/data-table'
import { getTableName } from 'remix/data-table'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import {
  createListedGroupStore,
  type ListedGroup,
  type ListedGroupStore,
} from '@vednemesicnik/server-kit/sign-in/listed-groups.server.ts'

import { organiserGroups } from './schema.generated.ts'

/**
 * The Google groups whose members may create meetings (`16a`). The code holds none; only an
 * administrator changes the list, which the kit's store checks inside the change's transaction.
 */
export type OrganiserGroup = ListedGroup

export type OrganiserGroupStore = Pick<ListedGroupStore, 'add' | 'list' | 'recordName' | 'remove'>

export function createOrganiserGroupStore(database: Database): OrganiserGroupStore {
  return createListedGroupStore(database, {
    isAdministrator: administers,
    table: getTableName(organiserGroups),
  })
}

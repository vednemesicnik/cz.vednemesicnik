import type { Database } from 'remix/data-table'
import { getTableName } from 'remix/data-table'
import { administers } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import {
  createListedGroupStore,
  type ListedGroup,
  type ListedGroupStore,
} from '@vednemesicnik/server-kit/sign-in/listed-groups.server.ts'

import { INVITABLE_GROUP_FIELD } from '../domain/settings-fields.ts'
import { invitableGroups } from './schema.generated.ts'

/**
 * The Google groups a meeting may invite (`16a`, `security.md` § Directory): the invitee search
 * shows no other group and a meeting saves no other. The code holds none; only an administrator
 * changes the list, which the kit's store checks inside the change's transaction. A meeting keeps
 * the people a group brought, so taking the group off the list changes no earlier invitation.
 */
export type InvitableGroup = ListedGroup

export type InvitableGroupStore = ListedGroupStore

export function createInvitableGroupStore(database: Database): InvitableGroupStore {
  return createListedGroupStore(database, {
    changeField: INVITABLE_GROUP_FIELD,
    isAdministrator: administers,
    table: getTableName(invitableGroups),
  })
}

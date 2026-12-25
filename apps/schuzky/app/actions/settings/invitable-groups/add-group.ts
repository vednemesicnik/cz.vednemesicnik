import { createAction } from 'remix/router'
import {
  addedGroupMessage,
  checkAddress,
  duplicateMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { InvitableGroupStore } from '../../../data/invitable-groups.server.ts'
import type { Directory } from '../../../directory/directory.server.ts'
import {
  accountGoneRefusal,
  closedGroupRefusal,
  DIRECTORY_DOWN_REFUSAL,
  type GroupRefusal,
} from '../../../domain/invitable-group.ts'
import { now } from '../../../domain/time.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { requireAdministrator } from '../../../middleware/auth.server.ts'
import { routes } from '../../../routes.ts'
import { backToGroups } from './back-to-groups.ts'
import { formText, roleLost } from '../change-steps.ts'
import type { RenderSettings } from '../render-settings.tsx'

/**
 * _Přidat_ in _Skupiny k pozvání_ (`16a`, `16g`): lists a group once every member of it has been
 * read, so that the one who picks it here learns of a closed group, not the organiser who invites
 * it. What needs no Google is checked first.
 */
export function createAddGroupAction({
  account,
  directory,
  domain,
  invitableGroups,
  renderSettings,
}: {
  account: AppAccount
  directory: Pick<Directory, 'members'>
  /** Without the `@`. */
  domain: string
  invitableGroups: Pick<InvitableGroupStore, 'add' | 'emails'>
  renderSettings: RenderSettings
}) {
  async function isConnected(): Promise<boolean> {
    return (await account.store.state()).status === 'connected'
  }

  return createAction(routes.settings.invitableGroups.add, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let user = context.auth.identity
      let value = formText(context, 'email')
      let refuse = (refusal: GroupRefusal) =>
        renderSettings(
          context,
          user,
          { refusedInvitable: { refusal, value: value.trim() } },
          { status: 400 },
        )

      let address = checkAddress(value, domain)
      if (!address.ok) return refuse({ error: address.message })
      let { email } = address
      let duplicate = { error: duplicateMessage('group', email) }
      if ((await invitableGroups.emails()).has(email)) return refuse(duplicate)

      let gone = accountGoneRefusal(account.expectedEmail)
      if (!(await isConnected())) return refuse(gone)
      let answer = await directory.members(email)
      if (answer.status === 'unknown-group') return refuse(closedGroupRefusal(answer.closedGroup))
      if (answer.status === 'unavailable') {
        // Asking is what finds out that Google no longer accepts the account.
        return refuse((await isConnected()) ? DIRECTORY_DOWN_REFUSAL : gone)
      }

      let result = await invitableGroups.add(user.email, email, answer.name, now())
      if (!result.ok) return result.reason === 'not-admin' ? roleLost(context) : refuse(duplicate)
      flashToast(context, { message: addedGroupMessage(email, answer.name), tone: 'neutral' })
      return backToGroups()
    },
  })
}

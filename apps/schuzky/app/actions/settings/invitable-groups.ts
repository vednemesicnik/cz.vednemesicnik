import { redirect } from 'remix/response/redirect'
import {
  addedGroupMessage,
  checkAddress,
  duplicateMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'

import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import {
  accountGoneRefusal,
  closedGroupRefusal,
  DIRECTORY_DOWN_REFUSAL,
  type GroupRefusal,
  removedGroupMessage,
} from '../../domain/invitable-group.ts'
import { now } from '../../domain/time.ts'
import type { AppAccount } from '../../middleware/app-account.server.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast } from '../../ui/toast.server.ts'
import { formText, idParam, type PageContext, roleLost } from './change-steps.ts'
import { INVITABLE_GROUPS_ID, type RefusedInvitableGroup } from './invitable-groups-section.tsx'

function backToGroups(): Response {
  return redirect(`${routes.settings.index.href()}#${INVITABLE_GROUPS_ID}`, 303)
}

/** Adding to _Skupiny k pozvání_ and removing from it (`16a`, `16b`, `16g`), by an administrator. */
export function createInvitableGroupChanges({
  account,
  directory,
  domain,
  invitableGroups,
  renderRefused,
}: {
  account: AppAccount
  directory: Pick<Directory, 'members'>
  /** Without the `@`. */
  domain: string
  invitableGroups: InvitableGroupStore
  /** The page again with the form as it was sent, as a 400. */
  renderRefused(
    context: PageContext,
    user: SignedInUser,
    refused: RefusedInvitableGroup,
  ): Promise<Response>
}) {
  async function isConnected(): Promise<boolean> {
    return (await account.store.state()).status === 'connected'
  }

  return {
    /**
     * Lists a group once every member of it has been read, so that the one who picks it here learns
     * of a closed group, not the organiser who invites it. What needs no Google is checked first.
     */
    async add(context: PageContext, user: SignedInUser): Promise<Response> {
      let value = formText(context, 'email')
      let refuse = (refusal: GroupRefusal) =>
        renderRefused(context, user, { refusal, value: value.trim() })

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

    async remove(
      context: PageContext,
      user: SignedInUser,
      param: string | undefined,
    ): Promise<Response> {
      let id = idParam(param)
      let group = (await invitableGroups.list()).find((candidate) => candidate.id === id)
      // Somebody else removed it meanwhile: the list says so by itself.
      if (group === undefined) return backToGroups()

      let result = await invitableGroups.remove(user.email, group.id)
      if (!result.ok && result.reason === 'not-admin') return roleLost(context)
      if (result.ok) {
        flashToast(context, {
          message: removedGroupMessage(group.email, group.name),
          tone: 'neutral',
        })
      }
      return backToGroups()
    },
  }
}

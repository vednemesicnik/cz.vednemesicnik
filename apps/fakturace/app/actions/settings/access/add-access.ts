import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { formText, roleLost } from '@vednemesicnik/server-kit/settings-change.server.ts'
import {
  type AccessKind,
  addedGroupMessage,
  administratorAddedMessage,
  checkAddress,
  duplicateMessage,
  groupRefusal,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'
import type { AccessDependencies } from './dependencies.ts'

/** _Přidat_ under the lists: an administrator, or a group whose members work with invoices. */
export function createAddAccessAction({
  accessGroups,
  administrators,
  checkMembership,
  domain,
  renderSettings,
}: AccessDependencies) {
  return createAction(routes.settings.access.add, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let editor = context.auth.identity
      let kind: AccessKind = formText(context, 'kind') === 'group' ? 'group' : 'account'
      let value = formText(context, 'email')
      let refuse = (error: string) =>
        renderSettings(context, editor, { addForm: { error, kind, value } }, { status: 400 })

      let address = checkAddress(value, domain)
      if (!address.ok) return refuse(address.message)
      let { email } = address

      let groupName: string | null = null
      if (kind === 'group') {
        /* Asked before the group is stored, so an address that is no group of the domain shows here
           and not as a list nobody gets in by. Whether the one who asks is a member does not
           matter; the answer names the group either way. */
        let answer = await checkMembership(editor.email, email)
        let refusal = groupRefusal(answer, email)
        if (refusal !== undefined) return refuse(refusal)
        if ('groupName' in answer) groupName = answer.groupName
      }

      let when = Temporal.Now.instant()
      let result =
        kind === 'account'
          ? await administrators.add(editor.email, email, when)
          : await accessGroups.add(editor.email, email, groupName, when)
      if (!result.ok) {
        if (result.reason === 'not-admin') return roleLost(context, routes.invoices.index.href())
        return refuse(duplicateMessage(kind, email))
      }

      let message =
        kind === 'account' ? administratorAddedMessage(email) : addedGroupMessage(email, groupName)
      flashToast(context, { message, tone: 'neutral' })
      return redirect(routes.settings.index.href(), 303)
    },
  })
}

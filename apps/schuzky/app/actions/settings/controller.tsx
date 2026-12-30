import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import {
  type AccessKind,
  addedGroupMessage,
  administratorAddedMessage,
  checkAddress,
  duplicateMessage,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import {
  askedAdministrator,
  removeAdministrator,
} from '@vednemesicnik/server-kit/sign-in/administrator-steps.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { ListedGroupChange } from '@vednemesicnik/server-kit/sign-in/listed-groups.server.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'
import { answerUnknownGroups } from '@vednemesicnik/server-kit/sign-in/unknown-groups.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { flashToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { AssociationCalendarStore } from '../../data/association-calendar.server.ts'
import type { OrganiserGroupStore } from '../../data/organiser-groups.server.ts'
import { now } from '../../domain/time.ts'
import { requireAdministrator } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { changesBySection } from './changes/change-view.tsx'
import { ChangesPage } from './changes/changes-page.tsx'
import { formText, type PageContext, roleLost, rowIdParam } from './change-steps.ts'
import type { RenderSettings } from './render-settings.tsx'

export type SettingsDependencies = {
  administrators: AdministratorStore
  associationCalendar: Pick<AssociationCalendarStore, 'find'>
  /** The membership service, its group names recorded as it answers. */
  checkMembership: MembershipCheck
  /** Without the `@`. */
  domain: string
  groups: OrganiserGroupStore
  renderSettings: RenderSettings
  settingsChanges: SettingsChangeStore
}

function backToSettings(): Response {
  return redirect(routes.settings.index.href(), 303)
}

/** The answer to a group's removal: the role lost, or the page as it now stands. */
function afterGroupRemoval(context: PageContext, result: ListedGroupChange): Response {
  if (!result.ok && result.reason === 'not-admin') return roleLost(context)
  return backToSettings()
}

/**
 * Nastavení (`16a`, `16b`): the page, its changes (`16k`), and the administrators and the organiser groups with their add
 * form and their removals. Every action is an administrator's; the stores check it again inside the
 * change, so a role lost meanwhile is seen.
 */
export default function createSettingsController({
  administrators,
  associationCalendar,
  checkMembership,
  domain,
  groups,
  renderSettings,
  settingsChanges,
}: SettingsDependencies) {
  return createController(routes.settings, {
    middleware: [requireAdministrator()],
    actions: {
      index(context) {
        return renderSettings(context, context.auth.identity)
      },

      async addAccess(context) {
        let user = context.auth.identity
        let kind: AccessKind = formText(context, 'kind') === 'group' ? 'group' : 'account'
        let value = formText(context, 'email')

        let refuse = (error: string) =>
          renderSettings(context, user, { addForm: { error, kind, value } }, { status: 400 })

        let address = checkAddress(value, domain)
        if (!address.ok) return refuse(address.message)

        let groupName: string | null = null
        if (kind === 'group') {
          /* The service is asked before the group is stored, so an address that is no group of the
             domain shows here and not at somebody's sign-in. Whether the one asking is a
             member does not matter; only that the service knows the group, and its answer names
             the group either way. */
          let answer = await checkMembership(user.email, address.email)
          if (answer.status === 'unknown-group') return refuse(unknownGroupMessage(address.email))
          if (answer.status === 'unavailable') return refuse(MEMBERSHIP_UNAVAILABLE_MESSAGE)
          groupName = answer.groupName
        }

        let result =
          kind === 'account'
            ? await administrators.add(user.email, address.email, now())
            : await groups.add(user.email, address.email, groupName, now())

        if (!result.ok) {
          if (result.reason === 'not-admin') return roleLost(context)
          return refuse(duplicateMessage(kind, address.email))
        }

        flashToast(context, {
          message:
            kind === 'account'
              ? administratorAddedMessage(address.email)
              : addedGroupMessage(address.email, groupName),
          tone: 'neutral',
        })
        return backToSettings()
      },

      async askRemoveAdmin(context) {
        let user = context.auth.identity
        let administrator = await askedAdministrator({
          administrators,
          id: context.params.id,
          self: user.email,
        })
        if (administrator === null) return backToSettings()

        return renderSettings(context, user, {
          question: { administrator, kind: 'administrator' },
        })
      },

      removeAdmin(context) {
        return removeAdministrator(context, {
          administrators,
          by: context.auth.identity.email,
          home: routes.home.href(),
          id: context.params.id,
          settings: routes.settings.index.href(),
        })
      },

      async askRemoveGroup(context) {
        let id = rowIdParam(context.params.id)
        if (id === null) return backToSettings()

        let listed = await groups.list()
        let group = listed.find((candidate) => candidate.id === id)
        if (group === undefined) return backToSettings()

        return renderSettings(context, context.auth.identity, {
          question: { group, isLast: listed.length === 1, kind: 'group' },
        })
      },

      async removeGroup(context) {
        let id = rowIdParam(context.params.id)
        if (id === null) return backToSettings()
        return afterGroupRemoval(context, await groups.remove(context.auth.identity.email, id))
      },

      async changes(context) {
        let [changes, calendar] = await Promise.all([
          settingsChanges.all(),
          associationCalendar.find(),
        ])
        return context.render(
          <ChangesPage
            sections={changesBySection(changes, calendar)}
            user={context.auth.identity}
          />,
        )
      },

      async checkGroups(context) {
        let listed = await groups.list()
        return answerUnknownGroups(
          checkMembership,
          context.auth.identity.email,
          listed.map((group) => group.email),
        )
      },
    },
  })
}

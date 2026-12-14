import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'
import { Session } from 'remix/session'
import { takeConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { readJobsSummary } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import {
  type AccessKind,
  addedGroupMessage,
  checkAddress,
  duplicateMessage,
  MEMBERSHIP_UNAVAILABLE_MESSAGE,
  unknownGroupMessage,
} from '@vednemesicnik/server-kit/sign-in/access-address.ts'
import type { MembershipCheck } from '@vednemesicnik/server-kit/sign-in/group-membership.server.ts'

import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { JobRunStore } from '../../data/job-runs.server.ts'
import type { OrganiserGroupStore } from '../../data/organiser-groups.server.ts'
import type { ChangeResult, UserStore } from '../../data/users.server.ts'
import type { Directory } from '../../directory/directory.server.ts'
import { now } from '../../domain/time.ts'
import { JOBS } from '../../jobs/jobs.ts'
import type { AppAccount } from '../../middleware/app-account.server.ts'
import { requireAdministrator, type SignedInUser } from '../../middleware/auth.server.ts'
import { routes } from '../../routes.ts'
import { flashToast, takeToast } from '../../ui/toast.server.ts'
import { formText, idParam, type PageContext, roleLost } from './change-steps.ts'
import { createInvitableGroupChanges } from './invitable-groups.ts'
import type { RefusedInvitableGroup } from './invitable-groups-section.tsx'
import { type AddForm, type RemovalQuestion, SettingsPage } from './settings-page.tsx'

export type SettingsDependencies = {
  account: AppAccount
  /** The membership service, its group names recorded as it answers. */
  checkMembership: MembershipCheck
  directory: Pick<Directory, 'members'>
  /** Without the `@`. */
  domain: string
  groups: OrganiserGroupStore
  invitableGroups: InvitableGroupStore
  jobRuns: JobRunStore
  users: UserStore
}

type PageState = {
  addForm?: AddForm
  question?: RemovalQuestion
  refusedInvitable?: RefusedInvitableGroup
}

function backToSettings(): Response {
  return redirect(routes.settings.index.href(), 303)
}

/** The answer to a removal the store refused: the role lost, or the page as it now stands. */
function afterRemoval(context: PageContext, result: ChangeResult): Response {
  if (!result.ok && result.reason === 'not-admin') return roleLost(context)
  // Only one's own row and the last administrator lack _Odebrat_; their refusal says nothing.
  return backToSettings()
}

/**
 * Nastavení (`16a`, `16b`): the administrators and the organiser groups, with their add form and
 * their removals, the groups to invite, the app's accounts, and how the background jobs are. Every
 * action is an administrator's; the stores check it again inside the change, so a role lost
 * meanwhile is seen.
 */
export default function createSettingsController({
  account,
  checkMembership,
  directory,
  domain,
  groups,
  invitableGroups,
  jobRuns,
  users,
}: SettingsDependencies) {
  async function renderSettings(
    context: PageContext,
    user: SignedInUser,
    state: PageState = {},
    init?: ResponseInit,
  ): Promise<Response> {
    let today = now()
    /* Taken before the page is drawn: the page is a stream, and the session is written back with its
       first part. */
    let refusal = takeConnectionRefusal(context.get(Session) as Session)
    let [administrators, organiserGroups, invitable, { status }, jobsSummary] = await Promise.all([
      users.listAdministrators(),
      groups.list(),
      invitableGroups.list(),
      account.store.state(),
      readJobsSummary(jobRuns, JOBS, today),
    ])
    return context.render(
      <SettingsPage
        account={{ expectedEmail: account.expectedEmail, refusal, status }}
        addForm={state.addForm}
        administrators={administrators}
        domain={domain}
        groups={organiserGroups}
        invitableGroups={invitable}
        jobsSummary={jobsSummary}
        question={state.question}
        refusedInvitable={state.refusedInvitable}
        toast={takeToast(context)}
        today={today}
        user={user}
      />,
      init,
    )
  }

  let invitableChanges = createInvitableGroupChanges({
    account,
    directory,
    domain,
    invitableGroups,
    renderRefused: (context, user, refusedInvitable) =>
      renderSettings(context, user, { refusedInvitable }, { status: 400 }),
  })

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
          /* The service is asked before the group is stored, so a group missing from its
             `allowedGroups` shows here and not at somebody's sign-in. Whether the one asking is a
             member does not matter; only that the service knows the group, and its answer names
             the group either way. */
          let answer = await checkMembership(user.email, address.email)
          if (answer.status === 'unknown-group') return refuse(unknownGroupMessage(address.email))
          if (answer.status === 'unavailable') return refuse(MEMBERSHIP_UNAVAILABLE_MESSAGE)
          groupName = answer.groupName
        }

        let result =
          kind === 'account'
            ? await users.addAdministrator(user.email, address.email, now())
            : await groups.add(user.email, address.email, groupName, now())

        if (!result.ok) {
          if (result.reason === 'not-admin') return roleLost(context)
          return refuse(duplicateMessage(kind, address.email))
        }

        flashToast(context, {
          message:
            kind === 'account'
              ? `${address.email} je správcem.`
              : addedGroupMessage(address.email, groupName),
          tone: 'neutral',
        })
        return backToSettings()
      },

      async askRemoveAdmin(context) {
        let user = context.auth.identity
        let id = idParam(context.params.id)
        if (id === null) return backToSettings()

        let administrators = await users.listAdministrators()
        let administrator = administrators.find((candidate) => candidate.id === id)
        if (
          administrator === undefined ||
          administrator.email === user.email ||
          administrators.length <= 1
        ) {
          return backToSettings()
        }

        return renderSettings(context, user, {
          question: { administrator, kind: 'administrator' },
        })
      },

      async removeAdmin(context) {
        let id = idParam(context.params.id)
        if (id === null) return backToSettings()
        return afterRemoval(
          context,
          await users.removeAdministrator(context.auth.identity.email, id),
        )
      },

      async askRemoveGroup(context) {
        let id = idParam(context.params.id)
        if (id === null) return backToSettings()

        let group = (await groups.list()).find((candidate) => candidate.id === id)
        if (group === undefined) return backToSettings()

        return renderSettings(context, context.auth.identity, {
          question: { group, kind: 'group' },
        })
      },

      async removeGroup(context) {
        let id = idParam(context.params.id)
        if (id === null) return backToSettings()
        return afterRemoval(context, await groups.remove(context.auth.identity.email, id))
      },

      addInvitableGroup(context) {
        return invitableChanges.add(context, context.auth.identity)
      },

      removeInvitableGroup(context) {
        return invitableChanges.remove(context, context.auth.identity, context.params.id)
      },
    },
  })
}

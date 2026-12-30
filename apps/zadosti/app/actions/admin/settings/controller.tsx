import type { AccountView } from '@vednemesicnik/server-kit/app-account/account-card.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { takeConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { Session } from 'remix/session'
import { redirect } from 'remix/response/redirect'
import { createController, type RequestContext } from 'remix/router'
import { flashToast, takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { GroupAnswers } from '@vednemesicnik/server-kit/sign-in/group-answers.server.ts'

import type { KindGroupStore } from '../../../data/kind-groups.server.ts'
import type { RequestStore } from '../../../data/requests.server.ts'
import { canHaveNoGroup, kindById, type RequestKind } from '../../../domain/request-kinds.ts'
import { now } from '../../../domain/time.ts'
import { requireDecider, type SignedInPerson } from '../../../middleware/auth.server.ts'
import type { AppContext } from '../../../router.ts'
import { routes } from '../../../routes.ts'
import { adminFrame } from '../admin-frame.ts'
import { ChangesPage } from './changes-page.tsx'
import { checkGroup } from './check-group.ts'
import type { GroupQuestion } from './group-dialog.tsx'
import { SettingsPage } from './settings-page.tsx'
import { savedToast } from './settings-words.ts'

export type SettingsControllerDependencies = {
  /** The account an admission is filed as. */
  account: AppAccount
  /** The administrator and the notice address, from the deployment. */
  adminEmail: string
  answers: GroupAnswers
  /** Without the `@`. */
  domain: string
  /** The deployment names the membership service, so a group can be set. */
  isMembershipConnected: boolean
  kindGroups: KindGroupStore
  kinds: readonly RequestKind[]
  requests: RequestStore
  settingsChanges: SettingsChangeStore
}

/** What a page of Settings draws with, whatever its route's params. */
type PageContext = Pick<AppContext, 'render' | 'url'> &
  Pick<RequestContext, 'get'> & {
    auth: { identity: SignedInPerson }
  }

const NOT_FOUND = () => new Response('Not Found', { status: 404 })

/** Whether a group set now is the kind's first, without which its public form answers 404. */
function isOpeningForm(kind: RequestKind, group: string | undefined): boolean {
  return group === undefined && !canHaveNoGroup(kind)
}

/**
 * Settings (`20f`) and a kind's group (`20w`), the administrator's alone: anybody else who signed
 * in gets 404 on every page and action, as for a page that is not there.
 */
export default function createSettingsController({
  account,
  adminEmail,
  answers,
  domain,
  isMembershipConnected,
  kindGroups,
  kinds,
  requests,
  settingsChanges,
}: SettingsControllerDependencies) {
  /** Settings, with the group's dialog over it when one stands at its address. */
  async function settingsPage(context: PageContext, question?: GroupQuestion) {
    let [groups, latestChange, frame] = await Promise.all([
      kindGroups.all(),
      settingsChanges.latest(),
      adminFrame(context, { kinds, requests }),
    ])
    /* Asked with the administrator's address: only whether the service knows the group matters,
       kept as long as any answer is. */
    let unknownGroups = new Set<string>()
    if (isMembershipConnected) {
      let asked = await Promise.all(
        [...groups].map(async ([kind, group]) => ({
          answer: await answers.ask(adminEmail, group),
          kind,
        })),
      )
      for (let { answer, kind } of asked) {
        if (answer.status === 'unknown-group') unknownGroups.add(kind)
      }
    }
    let accountView: AccountView = {
      expectedEmail: account.expectedEmail,
      refusal: takeConnectionRefusal(context.get(Session)),
      status: (await account.store.state()).status,
    }
    return context.render(
      <SettingsPage
        account={accountView}
        adminEmail={adminEmail}
        domain={domain}
        frame={frame}
        groups={groups}
        isMembershipConnected={isMembershipConnected}
        kinds={kinds}
        latestChange={latestChange}
        question={question}
        toast={question === undefined ? takeToast(context) : undefined}
        unknownGroups={unknownGroups}
      />,
    )
  }

  /**
   * The kind whose group the dialog sets, when the person may set it. Answers 404 instead for
   * anybody but the administrator, for an unknown kind, and while no service could check a group.
   */
  function editableKind(context: PageContext, param: string | undefined): RequestKind | Response {
    if (!context.auth.identity.access.isAdministrator) return NOT_FOUND()
    let kind = kindById(kinds, param ?? null)
    if (kind === null || !isMembershipConnected) return NOT_FOUND()
    return kind
  }

  return createController(routes.admin.settings, {
    actions: {
      index: {
        middleware: [requireDecider()],
        handler(context) {
          return context.auth.identity.access.isAdministrator ? settingsPage(context) : NOT_FOUND()
        },
      },

      changes: {
        middleware: [requireDecider()],
        async handler(context) {
          if (!context.auth.identity.access.isAdministrator) return NOT_FOUND()
          let changes = await settingsChanges.all()
          let frame = await adminFrame(context, { kinds, requests })
          return context.render(<ChangesPage changes={changes} frame={frame} kinds={kinds} />)
        },
      },

      askGroup: {
        middleware: [requireDecider()],
        async handler(context) {
          let kind = editableKind(context, context.params.kind)
          if (kind instanceof Response) return kind
          let group = (await kindGroups.all()).get(kind.id)
          return settingsPage(context, {
            isOpening: isOpeningForm(kind, group),
            kind,
            value: group ?? '',
          })
        },
      },

      /*
       * Saves the group, or takes it away where the kind may have none, and writes the change with
       * who made it. A group that stays as it stood writes nothing and leaves no report.
       */
      setGroup: {
        middleware: [requireDecider()],
        async handler(context) {
          let kind = editableKind(context, context.params.kind)
          if (kind instanceof Response) return kind
          let isOpening = isOpeningForm(kind, (await kindGroups.all()).get(kind.id))
          let sent = (context.get(FormData) as FormData).get('group')
          let checked = await checkGroup(typeof sent === 'string' ? sent : '', kind, {
            actor: adminEmail,
            answers,
            domain,
          })
          if (!checked.ok) {
            return settingsPage(context, {
              error: checked.message,
              isOpening,
              kind,
              value: checked.value,
            })
          }
          let isChanged = await kindGroups.setGroup(
            kind.id,
            checked.group,
            context.auth.identity.id,
            now(),
          )
          if (isChanged) {
            flashToast(context, { message: savedToast(checked.group, isOpening), tone: 'neutral' })
          }
          return redirect(routes.admin.settings.index.href(), 303)
        },
      },
    },
  })
}

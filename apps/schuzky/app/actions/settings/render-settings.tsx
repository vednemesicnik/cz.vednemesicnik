import { Session } from 'remix/session'
import { takeConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import { readJobsSummary } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import { takeToast } from '@vednemesicnik/server-kit/page-toast.server.ts'

import type { AssociationCalendarStore } from '../../data/association-calendar.server.ts'
import type { InvitableGroupStore } from '../../data/invitable-groups.server.ts'
import type { JobRunStore } from '../../data/job-runs.server.ts'
import type { OrganiserGroupStore } from '../../data/organiser-groups.server.ts'
import { now } from '../../domain/time.ts'
import { JOBS } from '../../jobs/jobs.ts'
import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { AccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import type { SignedInUser } from '../../middleware/auth.server.ts'
import type { CalendarQuestion } from './calendar-dialog.tsx'
import type { PageContext } from './change-steps.ts'
import type { RefusedInvitableGroup } from './invitable-groups-section.tsx'
import { type AddForm, type RemovalQuestion, SettingsPage } from './settings-page.tsx'

type PageState = {
  addForm?: AddForm
  calendarQuestion?: CalendarQuestion
  question?: RemovalQuestion
  refusedInvitable?: RefusedInvitableGroup
}

/** Draws Settings, with a form as it was refused or a dialog over it. */
export type RenderSettings = (
  context: PageContext,
  user: SignedInUser,
  state?: PageState,
  init?: ResponseInit,
) => Promise<Response>

/** The page of Settings (`16a`), for every action that answers with it. */
export function createRenderSettings({
  account,
  administrators,
  associationCalendar,
  domain,
  groups,
  invitableGroups,
  jobRuns,
  settingsChanges,
}: {
  account: AppAccount
  administrators: AdministratorStore
  associationCalendar: Pick<AssociationCalendarStore, 'find'>
  /** Without the `@`. */
  domain: string
  groups: OrganiserGroupStore
  invitableGroups: InvitableGroupStore
  jobRuns: JobRunStore
  settingsChanges: SettingsChangeStore
}): RenderSettings {
  return async (context, user, state = {}, init) => {
    /* Taken before the page is drawn: the page is a stream, and the session is written back with its
       first part. */
    let refusal = takeConnectionRefusal(context.get(Session) as Session)
    let [
      administratorList,
      organiserGroups,
      invitable,
      { status },
      jobsSummary,
      picked,
      latestChange,
    ] = await Promise.all([
      administrators.list(),
      groups.list(),
      invitableGroups.list(),
      account.store.state(),
      readJobsSummary(jobRuns, JOBS, now()),
      associationCalendar.find(),
      settingsChanges.latest(),
    ])
    // The banner over the page and its card say the same, also when the request itself found out
    // that the account is gone.
    context.set(AccountStatus, { expectedEmail: account.expectedEmail, status })
    /* Google is asked about the picked calendar, and the membership service about the groups, once a
       load, and not from under a dialog. */
    let isAlone = state.question === undefined && state.calendarQuestion === undefined
    let isChecked = picked !== null && status === 'connected' && isAlone
    return context.render(
      <SettingsPage
        account={{ expectedEmail: account.expectedEmail, refusal, status }}
        addForm={state.addForm}
        administrators={administratorList}
        calendar={{ checkLoad: isChecked ? newKey() : null, picked }}
        calendarQuestion={state.calendarQuestion}
        domain={domain}
        groups={organiserGroups}
        groupsCheckLoad={isAlone && organiserGroups.length > 0 ? newKey() : null}
        invitableGroups={invitable}
        jobsSummary={jobsSummary}
        latestChange={latestChange}
        question={state.question}
        refusedInvitable={state.refusedInvitable}
        toast={takeToast(context)}
        user={user}
      />,
      init,
    )
  }
}

import type { AppAccount } from '@vednemesicnik/server-kit/app-account/connect-steps.server.ts'
import { takeConnectionRefusal } from '@vednemesicnik/server-kit/app-account/connection-refusal.server.ts'
import type { JobRunStore } from '@vednemesicnik/server-kit/jobs/job-runs.server.ts'
import { readJobsSummary } from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { SettingsChangeStore } from '@vednemesicnik/server-kit/settings-changes/settings-changes.server.ts'
import type { AdministratorStore } from '@vednemesicnik/server-kit/sign-in/administrators.server.ts'
import { Session } from 'remix/session'

import type { AccessGroupStore } from '../../data/access-groups.server.ts'
import type { InvoiceRepository } from '../../data/invoice-repository.ts'
import { today } from '../../domain/dates.ts'
import { countIssuingPlans } from '../../domain/recurrence.ts'
import { JOBS } from '../../jobs/jobs.ts'
import type { Editor } from '../../middleware/auth.server.ts'
import { Repository } from '../../middleware/repository.server.ts'
import type { AppContext } from '../../router.ts'
import type { AddForm } from './access/access-section.tsx'
import type { SettingsQuestion } from './settings-dialog.tsx'
import { SettingsPage } from './settings-page.tsx'

/** What the page reads of an action's context. Loose, since the actions' contexts differ. */
type PageContext = { get(key: unknown): unknown; render: AppContext['render'] }

/** Draws Settings, with a form as it was refused or a dialog over it. */
export type RenderSettings = (
  context: PageContext,
  editor: Editor,
  state?: { addForm?: AddForm; question?: SettingsQuestion },
  init?: ResponseInit,
) => Promise<Response>

export type RenderSettingsSources = {
  accessGroups: Pick<AccessGroupStore, 'list'>
  account: AppAccount
  administrators: Pick<AdministratorStore, 'list'>
  /** Without the `@`. */
  domain: string
  jobRuns: JobRunStore
  /** The accountant's sheet; `null` while the deployment names none. */
  sheetHref: string | null
  settingsChanges: Pick<SettingsChangeStore, 'latest'>
}

/** The page of Settings (`9a`), for every action that answers with it. */
export function createRenderSettings({
  accessGroups,
  account,
  administrators,
  domain,
  jobRuns,
  settingsChanges,
  sheetHref,
}: RenderSettingsSources): RenderSettings {
  return async (context, editor, { addForm, question } = {}, init) => {
    let repository = context.get(Repository) as InvoiceRepository
    let [{ status }, groups, listed, people, plans, settings, latestChange, jobs, exported] =
      await Promise.all([
        account.store.state(),
        accessGroups.list(),
        administrators.list(),
        repository.listPeople(),
        repository.listRecurrencePlans(),
        repository.getSettings(),
        settingsChanges.latest(),
        readJobsSummary(jobRuns, JOBS, Temporal.Now.instant()),
        jobRuns.latestSucceeded('accounting'),
      ])
    let signer = people.find(({ id }) => id === settings.signingPersonId) ?? null
    /* The membership service is asked about the groups and the signer once a load, and not from under
       a dialog. */
    let isAsked = question === undefined

    return context.render(
      <SettingsPage
        account={{
          expectedEmail: account.expectedEmail,
          refusal: takeConnectionRefusal(context.get(Session) as Session),
          status,
        }}
        addForm={addForm}
        administrators={listed}
        domain={domain}
        editor={editor}
        groups={groups}
        latestChange={latestChange}
        groupsCheckLoad={isAsked && groups.length > 0 ? newKey() : null}
        question={question}
        signatures={{
          checkLoad: isAsked && signer !== null ? newKey() : null,
          issuingPlans: countIssuingPlans(plans, today()),
          signed: people.filter(({ signature }) => signature !== null),
          signer,
        }}
        jobs={jobs}
        settings={settings}
        sheet={{ exportedAt: exported?.startedAt ?? null, sheetHref }}
      />,
      init,
    )
  }
}

import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../../auth/session.server.ts'
import type { JobRunStore } from '../../../data/job-runs.server.ts'
import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import { RUN_LIMIT_MINUTES } from '@vednemesicnik/server-kit/jobs/job-run.ts'
import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import {
  readJobDetail,
  readJobRows,
  readJobState,
} from '@vednemesicnik/server-kit/jobs/job-screens.server.ts'
import { START_FROM_JOB } from '@vednemesicnik/ui/job-detail/component.tsx'
import type { ProofreadersStore } from '../../../data/proofreaders.server.ts'
import {
  MISSING_ADDRESS_JOB_TEXT,
  missingAddressTitle,
  TO_SETTINGS_LABEL,
} from '../../../domain/handover.ts'
import { PROOFREADING_DIGEST_JOB, readDigestRun } from '../../../domain/proofreading-digest.ts'
import { appJobByKey, type AppJobKey, jobByKey } from '../../../domain/jobs.ts'
import { START_FAILED_TOAST } from '@vednemesicnik/ui/public/job-labels.ts'
import { now } from '../../../domain/time.ts'
import { requireEditor } from '../../../middleware/auth.server.ts'
import type { JobStarter } from '../../../jobs/job-starter.server.ts'
import { flashToast, Toasts } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { driveView } from '../../issues/render.tsx'
import { JobPage } from './job-page.tsx'
import { JobsPage } from './jobs-page.tsx'

export type JobsDependencies = {
  /** Runs the jobs the app keeps the time of itself. */
  jobRunner: JobRunner<AppJobKey>
  /** The jobs the deployment lists (`releasedJobs`). */
  jobs: readonly Job[]
  proofreaders: ProofreadersStore
  runs: JobRunStore
  /** _Spustit teď_ (`14d`, `14e`) of the jobs in Apps Script whose `doPost` the deployment knows. */
  starter: JobStarter
}

function notFound(): Response {
  return new Response('Not Found', { status: 404 })
}

/** _Úlohy na pozadí_ (`14d`, `14e`), read from the recorded runs of the jobs and nothing else. */
export default function createJobsController(
  signedInUntil: SignedInUntilCookie,
  dependencies: JobsDependencies,
) {
  /** The app's own jobs always, one in Apps Script when the deployment knows its `doPost`. */
  function canStart(job: string): boolean {
    return appJobByKey(job) !== null || dependencies.starter.canStart(job)
  }

  /** Where _Spustit teď_ of that job posts, `null` for one that cannot be started. */
  function startHref(job: string): string | null {
    return canStart(job) ? routes.settings.jobs.start.href({ job }) : null
  }

  return createController(routes.settings.jobs, {
    middleware: [requireEditor(signedInUntil)],
    actions: {
      async index(context) {
        let today = now()
        let [rows, driveAccount] = await Promise.all([
          readJobRows(dependencies.runs, dependencies.jobs, today, {
            showHref: (job) => routes.settings.jobs.show.href({ job }),
            startHref,
          }),
          driveView(context),
        ])

        return context.render(
          <JobsPage
            driveAccount={driveAccount}
            person={context.auth.identity}
            rows={rows}
            toasts={context.get(Toasts) as readonly ToastMessage[]}
          />,
        )
      },

      async show(context) {
        let job = jobByKey(context.params.job, dependencies.jobs)
        if (job === null) return notFound()

        let today = now()
        let [detail, driveAccount] = await Promise.all([
          readJobDetail(dependencies.runs, job, today, startHref(job.key)),
          driveView(context),
        ])
        let { callout } = detail
        /* The digest that had nowhere to go: a warning until the address is saved, not until the
           next run, because saving it is what mends it (`14e`). A job that stopped reporting
           keeps its _Neběží_, which the banner sent the editors here for. */
        if (
          detail.state.kind !== 'stopped' &&
          job.key === PROOFREADING_DIGEST_JOB &&
          readDigestRun(detail.latest?.summary ?? null)?.kind === 'no-address' &&
          (await dependencies.proofreaders.find()) === null
        ) {
          let isAdmin = context.auth.identity.isAdmin
          callout = {
            action: isAdmin
              ? { href: `${routes.settings.index.href()}#proofreading`, label: TO_SETTINGS_LABEL }
              : undefined,
            error: null,
            text: MISSING_ADDRESS_JOB_TEXT,
            title: missingAddressTitle(isAdmin),
            tone: 'warning',
          }
        }

        return context.render(
          <JobPage
            callout={callout}
            driveAccount={driveAccount}
            history={detail.history}
            name={detail.name}
            neverText={detail.neverText}
            person={context.auth.identity}
            start={detail.start}
            toasts={context.get(Toasts) as readonly ToastMessage[]}
          />,
        )
      },

      /**
       * _Spustit teď_ (`14d`, `14e`): records who asked, then runs the app's own job, or has the
       * `doPost` of one in Apps Script run it, once. The answer does not wait for the run.
       * A start already waiting or a run under way starts nothing. When the script does not take
       * it, the row stays as it was and a toast says to try again (`11c`); the row shows _Běží_
       * from the request on, until the run reports.
       */
      async start(context) {
        let job = jobByKey(context.params.job, dependencies.jobs)
        if (job === null || !canStart(job.key)) return notFound()
        let from = (context.get(FormData) as FormData).get('from')
        let back = redirect(
          from === START_FROM_JOB
            ? routes.settings.jobs.show.href({ job: job.key })
            : routes.settings.jobs.index.href(),
          303,
        )

        let today = now()
        let { state } = await readJobState(dependencies.runs, job, today)
        if (state.kind === 'running') return back
        let person = context.auth.identity
        let by = { email: person.email, name: person.displayName }
        let own = appJobByKey(job.key)
        if (own !== null) {
          await dependencies.jobRunner.runNow(own.key, by)
          return back
        }

        let startKey = newKey()
        let isRequested = await dependencies.runs.requestStart({
          at: today,
          by,
          job: job.key,
          pendingSince: today.subtract({ minutes: RUN_LIMIT_MINUTES }),
          startKey,
        })
        if (!isRequested) return back

        let result = await dependencies.starter.start(job.key, startKey)
        if (!result.ok) {
          await dependencies.runs.markStartFailed(startKey, now())
          flashToast(context, START_FAILED_TOAST, 'error')
        }
        return back
      },
    },
  })
}

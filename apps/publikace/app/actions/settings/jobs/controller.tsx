import { redirect } from 'remix/response/redirect'
import { createController } from 'remix/router'

import type { SignedInUntilCookie } from '../../../auth/session.server.ts'
import type { JobRunStore } from '../../../data/job-runs.server.ts'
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
import { APP_JOBS, type AppJobKey, jobByKey } from '../../../domain/jobs.ts'
import { now } from '../../../domain/time.ts'
import { requireEditor } from '../../../middleware/auth.server.ts'
import { Toasts } from '../../../middleware/toasts.server.ts'
import { routes } from '../../../routes.ts'
import type { ToastMessage } from '../../../ui/toast/component.tsx'
import { driveView } from '../../issues/render.tsx'
import { JobPage } from './job-page.tsx'
import { JobsPage } from './jobs-page.tsx'

export type JobsDependencies = {
  /** Runs the jobs. */
  jobRunner: JobRunner<AppJobKey>
  proofreaders: ProofreadersStore
  runs: JobRunStore
}

function notFound(): Response {
  return new Response('Not Found', { status: 404 })
}

/** _Úlohy na pozadí_ (`14d`, `14e`), read from the recorded runs of the jobs and nothing else. */
export default function createJobsController(
  signedInUntil: SignedInUntilCookie,
  dependencies: JobsDependencies,
) {
  /** Where _Spustit teď_ of that job posts. */
  function startHref(job: string): string {
    return routes.settings.jobs.start.href({ job })
  }

  return createController(routes.settings.jobs, {
    middleware: [requireEditor(signedInUntil)],
    actions: {
      async index(context) {
        let today = now()
        let [rows, driveAccount] = await Promise.all([
          readJobRows(dependencies.runs, APP_JOBS, today, {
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
        let job = jobByKey(context.params.job)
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
       * _Spustit teď_ (`14d`, `14e`): records who asked, then runs the job once. The answer does not
       * wait for the run. A start already waiting or a run under way starts nothing. The row shows
       * _Běží_ from the request on, until the run ends.
       */
      async start(context) {
        let job = jobByKey(context.params.job)
        if (job === null) return notFound()
        let from = (context.get(FormData) as FormData).get('from')
        let back = redirect(
          from === START_FROM_JOB
            ? routes.settings.jobs.show.href({ job: job.key })
            : routes.settings.jobs.index.href(),
          303,
        )

        let { state } = await readJobState(dependencies.runs, job, now())
        if (state.kind === 'running') return back
        let person = context.auth.identity
        await dependencies.jobRunner.runNow(job.key, {
          email: person.email,
          name: person.displayName,
        })
        return back
      },
    },
  })
}

import type { JobRunner } from '@vednemesicnik/server-kit/jobs/job-runner.server.ts'
import { START_FROM_JOB } from '@vednemesicnik/ui/job-detail/component.tsx'
import { redirect } from 'remix/response/redirect'
import { createAction } from 'remix/router'

import { type JobKey, jobByKey } from '../../../jobs/jobs.ts'
import { requireAdministrator } from '../../../middleware/administrator.server.ts'
import { routes } from '../../../routes.ts'

/**
 * _Spustit teď_, an administrator's, since _Opakované faktury_ issues real invoices: starts the job
 * once and goes back to the page it was sent from. The answer does not wait for the run: that page
 * says _Běží_, or how the run ended.
 */
export function createStartJobAction(runner: JobRunner<JobKey>) {
  return createAction(routes.settings.jobs.start, {
    middleware: [requireAdministrator()],
    async handler(context) {
      let job = jobByKey(context.params.job)
      if (job === null) return new Response('Not Found', { status: 404 })
      let { displayName, email } = context.auth.identity
      await runner.runNow(job.key, { email, name: displayName })
      return redirect(
        context.formData.get('from') === START_FROM_JOB
          ? routes.settings.jobs.show.href({ job: job.key })
          : routes.settings.jobs.index.href(),
        303,
      )
    },
  })
}

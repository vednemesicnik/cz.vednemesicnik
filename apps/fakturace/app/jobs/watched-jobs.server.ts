import { AccountStatus } from '@vednemesicnik/server-kit/app-account/account-status.server.ts'
import type { ScheduledJob } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import type { RequestContext } from 'remix/router'

import { isAdministrator } from '../middleware/auth.server.ts'
import { type JobKey, JOBS } from './jobs.ts'

/**
 * The jobs the banner over a page tells its reader about: every one for an administrator, who alone
 * may start one, and none for anybody else. While the app cannot work as its account, the banner
 * about the account says why the accountant's sheet is not written, so a second one about the job
 * would only repeat it (`9l`). Read under `loadAccountStatus()`.
 */
export function watchedJobs(context: Pick<RequestContext, 'get'>): readonly ScheduledJob<JobKey>[] {
  if (!isAdministrator(context)) return []
  let isConnected = context.get(AccountStatus)?.status === 'connected'
  return isConnected ? JOBS : JOBS.filter(({ key }) => key !== 'accounting')
}

/**
 * _Úlohy na pozadí_ (`16d`): the jobs Schůzky runs in its own process, in the order the page lists
 * them, with their times on Prague's clock and the words people read of them. A new job is an entry
 * here and its function in `job-work.server.ts`.
 */

import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import type { ExactTimes } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

export type JobKey = 'limit-sweep' | 'session-sweep'

export type ScheduledJob = Job & { key: JobKey; schedule: ExactTimes }

export const JOBS: readonly ScheduledJob[] = [
  {
    failedCallout: tied`Úloha skončila s chybou. Záznamy, které měla smazat, zůstaly a smaže je příští běh.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Záznamy o přihlášeních, která už neplatí, se teď nemusejí smazat.`,
    key: 'session-sweep',
    name: 'Úklid přihlášení',
    schedule: { hour: 3, minute: 0 },
    summary: tied`maže přihlášení, která už neplatí, a lidi bez přihlášení, schůzky a role`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. Záznamy, které měla smazat, zůstaly a smaže je příští běh.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Záznamy o žádostech o odkaz se teď nemusejí včas smazat.`,
    key: 'limit-sweep',
    name: tied`Úklid žádostí o odkaz`,
    schedule: { minute: 0 },
    summary: tied`maže záznamy, podle kterých se hlídá počet žádostí o odkaz`,
  },
]

export function jobByKey(key: string | undefined): ScheduledJob | null {
  return JOBS.find((job) => job.key === key) ?? null
}

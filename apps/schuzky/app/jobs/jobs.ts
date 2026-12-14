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
    failedCallout: tied`Úloha skončila s chybou. Některé záznamy mohly v aplikaci zůstat.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Záznamy o přihlášeních, která už neplatí, se teď nemusejí smazat.`,
    key: 'session-sweep',
    name: 'Úklid přihlášení',
    schedule: { hour: 3, minute: 0 },
    summary: tied`maže záznamy o neplatných přihlášeních a nepotřebné údaje o uživatelích`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. Záznamy starší než hodinu se při tomto běhu nesmazaly.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Záznamy pro limity odesílání teď mohou v aplikaci zůstávat déle, než mají.`,
    key: 'limit-sweep',
    name: 'Úklid záznamů pro limity odesílání',
    schedule: { minute: 0 },
    summary: tied`maže záznamy starší než hodinu, které se už do limitů nepočítají`,
  },
]

export function jobByKey(key: string | undefined): ScheduledJob | null {
  return JOBS.find((job) => job.key === key) ?? null
}

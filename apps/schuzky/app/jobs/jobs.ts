/**
 * _Úlohy na pozadí_ (`16d`): the jobs Schůzky runs in its own process, in the order the page lists
 * them, with their times on Prague's clock and the words people read of them. A new job is an entry
 * here and its function in `job-work.server.ts`.
 */

import type { Job } from '@vednemesicnik/server-kit/jobs/job.ts'
import type { ExactTimes } from '@vednemesicnik/server-kit/jobs/job-schedule.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import { NOTICE_SETTLES_AFTER } from '../data/timed-notices.server.ts'
import { reminderFailureNote, reminderRunCallout, reminderRunEvent } from './reminder-run.ts'

export type JobKey =
  | 'closing'
  | 'event-check'
  | 'limit-sweep'
  | 'reminders'
  | 'retention'
  | 'session-sweep'

export type ScheduledJob = Job & {
  key: JobKey
  /**
   * How long after its start a scheduled run the process died in is taken up again. Only a job that
   * can run twice without doing anything twice has it; the others wait for their next time.
   */
  resumesAfter?: Temporal.Duration
  schedule: ExactTimes
}

const REMINDERS_FAILED = tied`Úloha skončila s chybou. Některé připomínky nemusely odejít.`

export const JOBS: readonly ScheduledJob[] = [
  {
    failedCallout: REMINDERS_FAILED,
    /* Its own sentence stands for the general one; when the job runs next follows either. */
    failedCalloutOf: (run, generic) => ({
      text: generic.replace(REMINDERS_FAILED, reminderRunCallout(run) ?? REMINDERS_FAILED),
      title: null,
    }),
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Připomínky k hlasování a výběru termínu teď nemusejí odejít.`,
    failureNote: reminderFailureNote,
    key: 'reminders',
    name: 'Připomínky',
    /* By then no e-mail of the dead run can be on its way. */
    resumesAfter: NOTICE_SETTLES_AFTER,
    runEvent: reminderRunEvent,
    schedule: { hour: 8, minute: 0 },
    summary: tied`hlasování připomene pozvaným bez hlasu jen den před koncem, výběr termínu pak organizátorovi obden`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. U některých schůzek se nepodařilo ověřit, jestli se událost v Kalendáři Google přesunula nebo smazala.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Změny z Kalendáře Google se teď u potvrzených schůzek nemusejí projevit.`,
    key: 'event-check',
    name: 'Kontrola událostí',
    schedule: { hour: 2, minute: 0 },
    summary: tied`porovná potvrzené schůzky s jejich událostmi v Kalendáři Google`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. Některé schůzky se nemusely uzavřít nebo zrušit.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Proběhlé schůzky se teď nemusejí uzavřít a nepotvrzené se po lhůtě nemusejí zrušit.`,
    key: 'closing',
    name: tied`Uzavírání a rušení schůzek`,
    schedule: { hour: 2, minute: 30 },
    summary: tied`uzavře proběhlé schůzky a nepotvrzené zruší 14 dní po posledním navrženém termínu`,
  },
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
  {
    failedCallout: tied`Úloha skončila s chybou. V aplikaci mohly zůstat některé schůzky, hlasy nebo jména hostů. V událostech těchto schůzek v kalendáři spolku mohli zůstat hosté i popis.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Schůzky, hlasy a jména hostů se teď po 12 měsících nemusejí smazat.`,
    key: 'retention',
    name: tied`Mazání po 12 měsících`,
    schedule: { hour: 3, minute: 10 },
    summary: tied`rok po konci nebo zrušení smaže schůzku i hlasy a s poslední schůzkou i jméno hosta; z události proběhlé schůzky odebere hosty a popis`,
  },
]

export function jobByKey(key: string | undefined): ScheduledJob | null {
  return JOBS.find((job) => job.key === key) ?? null
}

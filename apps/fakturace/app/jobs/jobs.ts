/**
 * _Úlohy na pozadí_ (`9l`): the jobs Fakturace runs in its own process, in the order the page lists
 * them, with their times on Prague's clock and the words people read of them. A new job is an entry
 * here and its function in `job-work.server.ts`.
 */

import type { ScheduledJob } from '@vednemesicnik/server-kit/jobs/scheduled-job.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import {
  standingOrdersCallout,
  standingOrdersEvent,
  standingOrdersNote,
} from './standing-orders-run.ts'

export type JobKey = 'accounting' | 'bounces' | 'session-sweep' | 'standing-orders'

const STANDING_ORDERS_FAILED = tied`Úloha skončila s chybou. Některé opakované faktury se nemusely vystavit a vystaveným může chybět PDF.`

export const JOBS: readonly ScheduledJob<JobKey>[] = [
  {
    failedCallout: STANDING_ORDERS_FAILED,
    /* Its own sentence stands for the general one; when the job runs next follows either. */
    failedCalloutOf: (run, generic) => ({
      text: generic.replace(
        STANDING_ORDERS_FAILED,
        standingOrdersCallout(run) ?? STANDING_ORDERS_FAILED,
      ),
      title: null,
    }),
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`Při vystavování opakovaných faktur nebo ukládání jejich PDF teď dochází k chybám.`,
    failureNote: standingOrdersNote,
    key: 'standing-orders',
    name: 'Opakované faktury',
    /* An issued invoice moves its plan's date, and a render has a key: a second run repeats neither. */
    resumesAfter: Temporal.Duration.from({ minutes: 10 }),
    runEvent: standingOrdersEvent,
    schedule: { minute: 0 },
    summary: tied`vystaví faktury podle pravidel opakování u odběratelů`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. U některých faktur může chybět štítek „Nedoručeno“.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`U některých faktur teď může chybět štítek „Nedoručeno“.`,
    key: 'bounces',
    name: 'Nedoručené e‑maily',
    schedule: { every: 15, unit: 'minute' },
    summary: tied`vyhledá ve schránce spolku zprávy o nedoručení e‑mailů s fakturami`,
  },
  {
    failedCallout: tied`Úloha skončila s chybou. V tabulce pro účetní nemusejí být poslední změny.`,
    failedEvent: tied`Skončila s chybou`,
    failingBanner: tied`V tabulce pro účetní teď nemusejí být poslední změny.`,
    key: 'accounting',
    name: 'Tabulka pro účetní',
    schedule: { minute: 0 },
    summary: tied`zapíše do tabulky nové a změněné faktury`,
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
]

export function jobByKey(key: string | undefined): ScheduledJob<JobKey> | null {
  return JOBS.find((job) => job.key === key) ?? null
}

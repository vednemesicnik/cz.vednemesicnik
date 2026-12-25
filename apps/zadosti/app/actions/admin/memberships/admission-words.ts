import type { PageToast } from '@vednemesicnik/server-kit/page-toast.server.ts'
import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { AdmissionStanding } from '../../../data/admissions.server.ts'
import { calendarDay } from '../../../domain/time.ts'

/** What an admission that is not finished says in the queue (`23a`). */
export const STANDING_LABELS: Record<AdmissionStanding, string> = {
  incomplete: tied`Přijetí není dokončené`,
  unconfirmed: tied`Přijetí není potvrzené`,
  unmailed: tied`E-mail o přijetí neodešel`,
}

/** Names the members' sheet wherever a link opens it. */
export const OPEN_SHEET_LABEL = tied`Otevřít tabulku členů`

export const FINISH_LABEL = tied`Dokončit přijetí`

/** What a recording came to, for the page it leaves the person on (`23e`, `23g`, `23h`). */
export const ADMISSION_TOASTS = {
  incomplete: { message: tied`Přijetí se nepodařilo dokončit.`, tone: 'error' },
  'not-written': {
    message: tied`Zapište přijetí znovu. Napoprvé se nic nezapsalo.`,
    tone: 'error',
  },
  recorded: {
    message: tied`Přijetí je zapsané, e-mail byl odeslán a přihláška je smazaná.`,
    tone: 'neutral',
  },
  resent: {
    message: tied`E-mail o přijetí byl odeslán a přihláška je smazaná.`,
    tone: 'neutral',
  },
  unconfirmed: { message: tied`Přijetí se nepodařilo potvrdit.`, tone: 'error' },
  unmailed: {
    message: tied`Přijetí je zapsané, ale e-mail se nepodařilo odeslat.`,
    tone: 'error',
  },
} as const satisfies Record<string, PageToast>

/** An application whose admission has to be finished cannot be closed. */
export const CLOSE_WAITS_TOAST: PageToast = {
  message: tied`Přihlášku teď nejde uzavřít. Čeká na dokončení přijetí.`,
  tone: 'error',
}

/** The day somebody entered while another one was already being recorded is not used. */
export function earlierDayToast(decidedOn: Temporal.PlainDate): PageToast {
  return {
    message: tied`Platí datum rozhodnutí ${calendarDay(decidedOn)}, které někdo zadal dřív.`,
    tone: 'error',
  }
}

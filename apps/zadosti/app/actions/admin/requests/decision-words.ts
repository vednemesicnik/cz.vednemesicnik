import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { Decision } from '../../../data/requests.server.ts'
import { ENROLMENT_KIND } from '../../../domain/request-kinds.ts'

/** What the app says about one decision and its e-mail, by the kind of request it ends. */
export type DecisionWords = {
  /** The toast of a decision whose e-mail did not go (`20p`, `22h`). */
  failedToast: string
  /** The history's row once the mail service took the e-mail. */
  mailed: string
  /** The toast of _Poslat znovu_. */
  resentToast: string
  /** The toast of a decision whose e-mail went. */
  sentToast: string
  /** The title of the callout while the e-mail has not gone. */
  unsent: string
}

const ACCOUNT_WORDS: Record<Decision['kind'], DecisionWords> = {
  declined: {
    failedToast: tied`Žádost je zamítnutá, ale e-mail se nepodařilo odeslat.`,
    mailed: tied`E-mail o zamítnutí žádosti odeslán`,
    resentToast: tied`E-mail o zamítnutí žádosti byl odeslán.`,
    sentToast: tied`Žádost je zamítnutá a e-mail byl odeslán.`,
    unsent: tied`E-mail o zamítnutí žádosti se nepodařilo odeslat`,
  },
  done: {
    failedToast: tied`Žádost je označená jako založená, ale e-mail se nepodařilo odeslat.`,
    mailed: tied`E-mail o založení účtu odeslán`,
    resentToast: tied`E-mail o založení účtu byl odeslán.`,
    sentToast: tied`Žádost je označená jako založená a e-mail byl odeslán.`,
    unsent: tied`E-mail o založení účtu se nepodařilo odeslat`,
  },
}

const ENROLMENT_WORDS: Record<Decision['kind'], DecisionWords> = {
  declined: {
    failedToast: tied`Rozhodnutí o nepřijetí je zapsané, ale e-mail se nepodařilo odeslat.`,
    mailed: tied`E-mail o nepřijetí do redakce odeslán`,
    resentToast: tied`E-mail o nepřijetí do redakce byl odeslán.`,
    sentToast: tied`Rozhodnutí o nepřijetí je zapsané a e-mail byl odeslán.`,
    unsent: tied`E-mail o nepřijetí do redakce se nepodařilo odeslat`,
  },
  done: {
    failedToast: tied`Rozhodnutí o přijetí je zapsané, ale e-mail se nepodařilo odeslat.`,
    mailed: tied`E-mail o přijetí do redakce odeslán`,
    resentToast: tied`E-mail o přijetí do redakce byl odeslán.`,
    sentToast: tied`Rozhodnutí o přijetí je zapsané a e-mail byl odeslán.`,
    unsent: tied`E-mail o přijetí do redakce se nepodařilo odeslat`,
  },
}

/** @param kindId The request's kind, one whose decided requests are kept. */
export function decisionWords(kindId: string, decision: Decision['kind']): DecisionWords {
  return (kindId === ENROLMENT_KIND.id ? ENROLMENT_WORDS : ACCOUNT_WORDS)[decision]
}

/** Another window decided the request first: nothing was written (`20d`, `20e`, `20k`). */
export function alreadyDecidedToast(kindId: string): string {
  return kindId === ENROLMENT_KIND.id
    ? tied`Přihláška už je vyřízená.`
    : tied`Žádost už je vyřízená.`
}

/** Under the title of the callout while the e-mail has not gone (`20p`, `22h`). */
export const DECISION_STANDS = tied`Rozhodnutí platí.`

export const RESEND_FAILED_TOAST = tied`Zkuste e-mail poslat později. Ani tentokrát se ho nepodařilo odeslat.`

/**
 * What a submit says while its form waits on the mail service alone, since the decision is
 * written first (09150jo4).
 */
export const SENDING_MAIL = tied`Odesílá se e-mail…`

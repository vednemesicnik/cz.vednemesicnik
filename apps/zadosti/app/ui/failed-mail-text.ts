import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { FailedMail } from '../data/requests.server.ts'

/** The history's row for an e-mail that did not go: the notice, or one to whoever asked. */
export const FAILED_MAIL_TEXT: Record<FailedMail, string> = {
  declined: tied`Nepodařilo se odeslat e-mail o zamítnutí žádosti`,
  done: tied`Nepodařilo se odeslat e-mail o založení účtu`,
  ended: tied`Nepodařilo se odeslat e-mail o ukončení žádosti`,
  notice: tied`Nepodařilo se odeslat upozornění na žádost`,
  received: tied`Nepodařilo se odeslat potvrzení, že přihláška přišla`,
}

/** The same rows of an application for membership, whose `done` is its admission (`23h`). */
export const MEMBERSHIP_FAILED_MAIL_TEXT: Record<FailedMail, string> = {
  ...FAILED_MAIL_TEXT,
  done: tied`Nepodařilo se odeslat e-mail o přijetí do spolku`,
  notice: tied`Nepodařilo se odeslat upozornění na přihlášku`,
}

/** The same rows of an enrolment (`22b`, `22h`). */
export const ENROLMENT_FAILED_MAIL_TEXT: Record<FailedMail, string> = {
  ...FAILED_MAIL_TEXT,
  declined: tied`Nepodařilo se odeslat e-mail o nepřijetí do redakce`,
  done: tied`Nepodařilo se odeslat e-mail o přijetí do redakce`,
  notice: tied`Nepodařilo se odeslat upozornění na přihlášku`,
}

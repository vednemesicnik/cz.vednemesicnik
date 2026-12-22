import { tied } from '@vednemesicnik/ui/public/typography.ts'

import type { FailedMail } from '../data/requests.server.ts'

/** The history's row for an e-mail that did not go: the notice, or one to whoever asked. */
export const FAILED_MAIL_TEXT: Record<FailedMail, string> = {
  declined: tied`Nepodařilo se odeslat e-mail o zamítnutí žádosti`,
  done: tied`Nepodařilo se odeslat e-mail o založení účtu`,
  ended: tied`Nepodařilo se odeslat e-mail o ukončení žádosti`,
  notice: tied`Nepodařilo se odeslat upozornění na žádost`,
}

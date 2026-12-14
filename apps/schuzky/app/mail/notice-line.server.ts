import { isPermanentRefusal, type Mailer } from '@vednemesicnik/server-kit/mail/mailer.server.ts'

import { noticeEmail } from './notice-email.server.ts'
import type { SendNotice } from './send-notice.server.ts'

/** The line over a mail service: an e-mail is rendered and handed to `mailer`. */
export function createNoticeLine(mailer: Mailer): SendNotice {
  return async (notice) => {
    try {
      let result = await mailer(noticeEmail(notice))
      if (result.ok) return { ok: true }
      return { ok: false, reason: isPermanentRefusal(result) ? 'refused' : 'unavailable' }
    } catch (error) {
      console.error(`[mail] the e-mail ${notice.idempotencyKey} was not rendered`, error)
      return { ok: false, reason: 'refused' }
    }
  }
}

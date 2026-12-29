import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailButton } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { donationNoticeEmail } from './donation-notice-email.server.ts'
import { enrolmentNoticeEmail } from './enrolment-notice-email.server.ts'
import { membershipNoticeEmail } from './membership-notice-email.server.ts'
import { noticeEmail } from './notice-email.server.ts'

const AT = Temporal.Instant.from('2026-12-21T20:14:00Z')

const SHARED = {
  href: 'https://zadosti.vednemesicnik.test/requests/cm4k9w2xq7h5n3p8r6t1v0zb',
  requestId: 'cm4k9w2xq7h5n3p8r6t1v0zb',
  to: 'vyrizeni@vednemesicnik.test',
}

const ACCOUNT_REQUEST = {
  contactEmail: 'petr.maly@external.test',
  firstName: 'Petr',
  id: SHARED.requestId,
  lastName: 'Malý',
  message: '',
  proposedAddress: null,
  role: 'member',
  source: null,
  verifiedAt: AT,
} as const

describe('the button of a notice', () => {
  it('leaves the space above the sign-off to the ending, whatever the kind of the request', () => {
    let notices = [
      [noticeEmail({ ...SHARED, request: ACCOUNT_REQUEST }), 'Otevřít žádost'],
      [donationNoticeEmail({ ...SHARED, verifiedAt: AT, year: 2025 }), 'Otevřít žádost'],
      [enrolmentNoticeEmail({ ...SHARED, verifiedAt: AT }), 'Otevřít přihlášku'],
      [membershipNoticeEmail({ ...SHARED, sentAt: AT }), 'Otevřít přihlášku'],
    ] as const
    for (let [{ htmlBody }, label] of notices) {
      assert.ok(htmlBody.includes(emailButton(SHARED.href, label, { isLast: true })))
    }
  })
})

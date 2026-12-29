import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailCard } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { donationEndedEmail } from './donation-ended-email.server.ts'

describe('the e-mail that ends a donation request', () => {
  it('sets the reason in the shared card as typed, escaped and with its line breaks', () => {
    let message = donationEndedEmail({
      reason:
        'Dar z účtu <Novotná> jsme nenašli.\nPošlete nám datum platby.\n\nPak požádejte znovu.',
      replyTo: 'dary@vednemesicnik.test',
      requestId: 'cq8w2n5x7k3m9p4r6t1v0z2b',
      to: 'jana.novotna@external.test',
      year: 2025,
    })

    assert.equal(message.to, 'jana.novotna@external.test')
    assert.equal(message.replyTo, 'dary@vednemesicnik.test')
    assert.equal(message.subject, 'Vaše žádost o potvrzení o daru za rok 2025')
    assert.equal(message.idempotencyKey, 'zadosti-donation-ended:cq8w2n5x7k3m9p4r6t1v0z2b')
    assert.ok(
      message.htmlBody.includes(
        emailCard([
          'Dar z účtu &lt;Novotná&gt; jsme nenašli.<br>Pošlete nám datum platby.',
          'Pak požádejte znovu.',
        ]),
      ),
    )
  })
})

import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { type DecidedRequest, decisionEmail } from './decision-email.server.ts'

const AT = Temporal.Instant.from('2026-12-03T09:12:00Z')

const DONE: DecidedRequest = {
  contactEmail: 'petr.maly@external.test',
  decision: {
    at: AT,
    by: 'Marie Horáková',
    createdAddress: 'petr.maly2@vednemesicnik.test',
    kind: 'done',
    mailedAt: null,
  },
  id: 12,
}

const DECLINED: DecidedRequest = {
  contactEmail: 'petr.maly@external.test',
  decision: {
    at: AT,
    by: 'Marie Horáková',
    kind: 'declined',
    mailedAt: null,
    reason: 'V evidenci členů vás nenacházíme.\n<b>Napište</b> nám, kdy jste přihlášku podali.',
  },
  id: 13,
}

describe('the e-mails about a decision', () => {
  it('tells the applicant the created address, with answers going to the administrator', () => {
    let message = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DONE })

    assert.equal(message.to, 'petr.maly@external.test')
    assert.equal(message.replyTo, 'admin@vednemesicnik.test')
    assert.equal(message.subject, 'Váš účet na doméně spolku je založený')
    assert.equal(message.idempotencyKey, 'ucty-done:12:2026-12-03T09:12:00.000Z')
    assert.match(message.htmlBody, /<b>petr\.maly2@vednemesicnik\.test<\/b>\./)
    assert.match(message.htmlBody, /samostatném e-mailu od Googlu/)
    assert.match(message.htmlBody, /Pokud nám chcete napsat, odpovězte na tento e-mail\./)
  })

  it('quotes the reason as typed, escaped and with its line breaks', () => {
    let message = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DECLINED })

    assert.equal(message.subject, 'Vaše žádost o účet na doméně spolku')
    assert.equal(message.idempotencyKey, 'ucty-declined:13:2026-12-03T09:12:00.000Z')
    assert.match(message.htmlBody, /vaši žádost o účet jsme zamítli\./)
    assert.match(
      message.htmlBody,
      /white-space:pre-line">V evidenci členů vás nenacházíme\.\n&lt;b&gt;Napište&lt;\/b&gt; nám/,
    )
  })

  it('keeps the key of a decision for every attempt', () => {
    let first = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DONE })
    let again = decisionEmail({
      replyTo: 'admin@vednemesicnik.test',
      request: { ...DONE, decision: { ...DONE.decision, mailedAt: AT.add({ minutes: 5 }) } },
    })

    assert.equal(again.idempotencyKey, first.idempotencyKey)
  })
})

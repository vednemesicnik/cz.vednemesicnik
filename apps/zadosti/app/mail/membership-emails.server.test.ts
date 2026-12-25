import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { membershipAdmittedEmail } from './membership-admitted-email.server.ts'
import { membershipNoticeEmail } from './membership-notice-email.server.ts'
import { membershipReceivedEmail } from './membership-received-email.server.ts'

function plain(html: string): string {
  return html.replaceAll(/\u00a0|&nbsp;/g, ' ')
}

describe('the e-mails of an application for membership', () => {
  it('confirms it to the applicant with its code, answered by the leadership', () => {
    let message = membershipReceivedEmail({
      applicationCode: 'VDM-ABCD-EF',
      replyTo: 'clenstvi@vednemesicnik.test',
      requestId: 'request',
      to: 'adam.rezek@external.test',
    })

    assert.equal(message.subject, 'Přihlášku do spolku Vedneměsíčník máme')
    assert.equal(message.replyTo, 'clenstvi@vednemesicnik.test')
    assert.equal(message.idempotencyKey, 'zadosti-received:request')
    let body = plain(message.htmlBody)
    assert.match(body, /VDM-ABCD-EF/)
    assert.match(body, /Odesláním přihlášky členství nevzniká/)
    assert.match(body, /do 12 měsíců od odeslání/)
    assert.doesNotMatch(body, /adam\.rezek/)
  })

  it('welcomes a member without the day of the decision, answered by the leadership', () => {
    let message = membershipAdmittedEmail({
      applicationCode: 'VDM-ABCD-EF',
      replyTo: 'clenstvi@vednemesicnik.test',
      requestId: 'request',
      to: 'adam.rezek@external.test',
    })

    assert.equal(message.subject, 'Přijali jsme vás do spolku Vedneměsíčník')
    assert.equal(message.replyTo, 'clenstvi@vednemesicnik.test')
    assert.equal(message.idempotencyKey, 'zadosti-admitted:request')
    let body = plain(message.htmlBody)
    assert.match(body, /VDM-ABCD-EF/)
    assert.doesNotMatch(body, /adam\.rezek/)
  })

  it('tells the group with a link and no address to answer', () => {
    let message = membershipNoticeEmail({
      href: 'https://zadosti.vednemesicnik.test/requests/request',
      requestId: 'request',
      sentAt: Temporal.Instant.from('2026-12-01T09:00:00Z'),
      to: 'vedeni@vednemesicnik.test',
    })

    assert.equal(message.subject, 'Nová přihláška do spolku')
    assert.equal(message.replyTo, undefined)
    assert.match(
      message.htmlBody,
      /href="https:\/\/zadosti\.vednemesicnik\.test\/requests\/request"/,
    )
  })
})

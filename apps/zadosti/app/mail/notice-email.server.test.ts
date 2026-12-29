import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailButton } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { noticeEmail, type NoticeRequest } from './notice-email.server.ts'

const REQUEST: NoticeRequest = {
  contactEmail: 'petr.maly@external.test',
  firstName: 'Petr',
  id: 'cm4k9w2xq7h5n3p8r6t1v0zb',
  role: 'member',
  lastName: 'Malý',
  message: 'Jsem ve spolku od září.\nÚčet mi nezaložili.',
  proposedAddress: 'petr.maly@vednemesicnik.test',
  source: 'schuzky',
  verifiedAt: Temporal.Instant.from('2026-11-30T20:14:00Z'),
}

const HREF = 'https://zadosti.vednemesicnik.test/requests/cm4k9w2xq7h5n3p8r6t1v0zb'

/* A style that sets a text colour sets its ground too, and the other way round (`html.server.ts`). */
function unpairedColours(html: string): string[] {
  return [...html.matchAll(/style="([^"]*)"/g)]
    .map((match) => match[1] ?? '')
    .filter((style) => /(^|;)color:/.test(style) !== /(^|;)background(-color)?:/.test(style))
}

describe('the notice to the administrator', () => {
  it('names the request and lets an answer reach the applicant', () => {
    let message = noticeEmail({ href: HREF, request: REQUEST, to: 'admin@vednemesicnik.test' })

    assert.equal(message.to, 'admin@vednemesicnik.test')
    assert.equal(message.replyTo, 'petr.maly@external.test')
    assert.equal(message.subject, 'Žádost o účet: Petr Malý')
    assert.equal(
      message.idempotencyKey,
      'zadosti-notice:cm4k9w2xq7h5n3p8r6t1v0zb:2026-11-30T20:14:00.000Z',
    )
    assert.match(message.htmlBody, /člen spolku/)
    assert.match(message.htmlBody, /petr\.maly@vednemesicnik\.test/)
    assert.match(message.htmlBody, /Ze Schůzek/)
    assert.match(message.htmlBody, /white-space:pre-wrap">Jsem ve spolku od září\.\nÚčet/)
    assert.match(
      message.htmlBody,
      /href="https:\/\/zadosti\.vednemesicnik\.test\/requests\/cm4k9w2xq7h5n3p8r6t1v0zb"/,
    )
  })

  it('ends as every e-mail of the apps, with the line about answering the applicant under the sign-off', () => {
    let html = noticeEmail({
      href: HREF,
      request: REQUEST,
      to: 'admin@vednemesicnik.test',
    }).htmlBody

    assert.ok(html.indexOf('Otevřít žádost') < html.indexOf('S\u00a0pozdravem'))
    assert.ok(
      html.indexOf('S\u00a0pozdravem') < html.indexOf('Odpovědí na tento e-mail píšete žadateli.'),
    )
    assert.match(html, /Vedneměsíčník, z\. s\. IČO: 22851356/)
    assert.match(
      html,
      /Upozornění posíláme na tuto adresu, když žadatel potvrdí kontaktní e-mail kódem\./,
    )
  })

  it('leaves out a fact without a value and says why the address is missing', () => {
    let message = noticeEmail({
      href: HREF,
      request: { ...REQUEST, message: '', proposedAddress: null, source: null },
      to: 'admin@vednemesicnik.test',
    })

    assert.doesNotMatch(message.htmlBody, /Odkud žádost přišla|Zpráva/)
    assert.match(message.htmlBody, /Z\u00a0tohoto jména ji navrhnout nelze\./)
  })

  it('leaves out a source the app no longer names', () => {
    let message = noticeEmail({
      href: HREF,
      request: { ...REQUEST, source: 'zpravodaj' },
      to: 'admin@vednemesicnik.test',
    })

    assert.doesNotMatch(message.htmlBody, /Odkud žádost přišla|zpravodaj/)
  })

  it('keeps a line break of a forged name out of the subject', () => {
    let message = noticeEmail({
      href: HREF,
      request: { ...REQUEST, lastName: 'Malý\r\nBcc: x@external.test' },
      to: 'admin@vednemesicnik.test',
    })

    assert.equal(message.subject, 'Žádost o účet: Petr Malý Bcc: x@external.test')
  })

  it('keeps what the applicant typed as text', () => {
    let message = noticeEmail({
      href: HREF,
      request: { ...REQUEST, firstName: '<script>', message: '<a href="x">' },
      to: 'admin@vednemesicnik.test',
    })

    assert.doesNotMatch(message.htmlBody, /<script>|<a href="x">/)
    assert.match(message.htmlBody, /&lt;a href=&quot;x&quot;&gt;/)
  })

  it('lets a long address break, so the table of details fits a phone', () => {
    let proposedAddress = `${'a'.repeat(40)}@vednemesicnik.test`
    let { htmlBody } = noticeEmail({
      href: HREF,
      request: { ...REQUEST, proposedAddress },
      to: 'admin@vednemesicnik.test',
    })

    assert.match(htmlBody, new RegExp(`overflow-wrap:anywhere">${proposedAddress}</td>`))
  })

  it('leaves the space between the button and the sign-off to the ending', () => {
    let { htmlBody } = noticeEmail({ href: HREF, request: REQUEST, to: 'admin@vednemesicnik.test' })
    assert.ok(htmlBody.includes(emailButton(HREF, 'Otevřít žádost', { isLast: true })))
  })

  it('colours a filled area alone, and always its ground and text together', () => {
    let html = noticeEmail({
      href: HREF,
      request: REQUEST,
      to: 'admin@vednemesicnik.test',
    }).htmlBody
    assert.deepEqual(unpairedColours(html), [])
    assert.ok(html.includes('background-color:#7c3aed;'))
  })
})

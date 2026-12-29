import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { emailCard } from '@vednemesicnik/server-kit/mail/body.server.ts'
import { describe, it } from 'remix/test'

import { type DecidedRequest, decisionEmail } from './decision-email.server.ts'

const AT = Temporal.Instant.from('2026-12-03T09:12:00Z')

const DONE: DecidedRequest = {
  contactEmail: 'petr.maly@external.test',
  decision: {
    at: AT,
    by: 'Marie Horáková',
    kind: 'done',
    mailedAt: null,
  },
  rowid: 12,
}

const DECLINED: DecidedRequest = {
  contactEmail: 'petr.maly@external.test',
  decision: {
    at: AT,
    by: 'Marie Horáková',
    kind: 'declined',
    mailedAt: null,
    reason:
      'V evidenci členů vás nenacházíme.\n<b>Napište</b> nám, kdy jste přihlášku podali.\n\nNovou žádost můžete poslat hned.',
  },
  rowid: 13,
}

/* A style that sets a text colour sets its ground too, and the other way round (the kit's `email-colors.ts`). */
function unpairedColours(html: string): string[] {
  return [...html.matchAll(/style="([^"]*)"/g)]
    .map((match) => match[1] ?? '')
    .filter((style) => /(^|;)color:/.test(style) !== /(^|;)background(-color)?:/.test(style))
}

describe('the e-mails about a decision', () => {
  it('tells the applicant the account is created, without an address, with answers going to the administrator', () => {
    let message = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DONE })

    assert.equal(message.to, 'petr.maly@external.test')
    assert.equal(message.replyTo, 'admin@vednemesicnik.test')
    assert.equal(message.subject, 'Váš účet na doméně spolku je založený')
    assert.equal(message.idempotencyKey, 'zadosti-done:12:2026-12-03T09:12:00.000Z')
    assert.match(message.htmlBody, /založili jsme vám účet\./)
    assert.match(
      message.htmlBody,
      /Přihlašovací údaje hledejte v\u00a0samostatném e-mailu od Googlu\./,
    )
    assert.match(message.htmlBody, /Pokud vám adresa účtu chybí, odpovězte nám na tento e-mail\./)
    assert.doesNotMatch(message.htmlBody, /@vednemesicnik/)
    assert.doesNotMatch(message.htmlBody, /Pokud nám chcete napsat|Máte dotaz\?/)
    assert.match(message.htmlBody, /S\u00a0pozdravem<\/p>/)
    assert.match(message.htmlBody, /Vedneměsíčník, z\. s\. IČO: 22851356/)
    assert.match(
      message.htmlBody,
      /Tento e-mail jsme vám poslali, protože tato adresa je uvedená jako kontaktní e-mail ve vyřízené žádosti o\u00a0účet\./,
    )
  })

  it('sets the reason in the shared card as typed, escaped and with its line breaks', () => {
    let message = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DECLINED })

    assert.equal(message.subject, 'Vaše žádost o účet na doméně spolku')
    assert.equal(message.idempotencyKey, 'zadosti-declined:13:2026-12-03T09:12:00.000Z')
    assert.match(message.htmlBody, /vaši žádost o účet jsme zamítli\./)
    assert.ok(
      message.htmlBody.includes(
        emailCard(
          [
            'V evidenci členů vás nenacházíme.<br>&lt;b&gt;Napište&lt;/b&gt; nám, kdy jste přihlášku podali.',
            'Novou žádost můžete poslat hned.',
          ],
          { isLast: true },
        ),
      ),
    )
    assert.match(message.htmlBody, /Máte dotaz\? Odpovězte na tento e-mail\./)
    assert.match(message.htmlBody, /ve vyřízené žádosti o\u00a0účet\./)
  })

  it('keeps the key of a decision for every attempt', () => {
    let first = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DONE })
    let again = decisionEmail({
      replyTo: 'admin@vednemesicnik.test',
      request: { ...DONE, decision: { ...DONE.decision, mailedAt: AT.add({ minutes: 5 }) } },
    })

    assert.equal(again.idempotencyKey, first.idempotencyKey)
  })

  it('colours a filled area alone, and always its ground and text together', () => {
    let html = decisionEmail({ replyTo: 'admin@vednemesicnik.test', request: DECLINED }).htmlBody
    assert.deepEqual(unpairedColours(html), [])
    assert.match(html, /background-color:#f0f4f8;color:#121418/)
  })
})

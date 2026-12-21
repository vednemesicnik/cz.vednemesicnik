import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { ACCOUNT_CODE_WORDS, codeEmail, DONATION_CODE_WORDS } from './code-email.server.ts'

describe('the code e-mail', () => {
  it('carries the code and the ending, with nothing to answer and no address but the logo', () => {
    let message = codeEmail({
      code: 'K7M29XQP',
      codeId: 'cq8w2n5x7k3m9p4r6t1v0z2b',
      to: 'petr.maly@external.test',
      words: ACCOUNT_CODE_WORDS,
    })

    assert.equal(message.subject, 'Kód K7M29XQP')
    assert.equal(message.replyTo, undefined)
    assert.match(message.htmlBody, />K7M29XQP</)
    assert.match(message.htmlBody, /S\u00a0pozdravem<\/p>/)
    assert.match(message.htmlBody, /Vedneměsíčník, z\. s\. IČO: 22851356/)
    assert.match(
      message.htmlBody,
      /Tento e-mail jsme vám poslali, protože někdo uvedl tuto adresu jako kontaktní e-mail v\u00a0žádosti o\u00a0účet\./,
    )
    assert.doesNotMatch(message.htmlBody, /Odpovězte|odpovězte|petr\.maly|<a /)
  })
  it('says that the code is for a donation confirmation (`11f`)', () => {
    let { htmlBody } = codeEmail({
      code: 'K7M29XQP',
      codeId: 'cq8w2n5x7k3m9p4r6t1v0z2b',
      to: 'jana.novotna@external.test',
      words: DONATION_CODE_WORDS,
    })

    assert.match(htmlBody, /Váš kód pro žádost o\u00a0potvrzení o\u00a0daru:/)
    assert.match(htmlBody, /v\u00a0žádosti o\u00a0potvrzení o\u00a0daru\./)
    assert.doesNotMatch(htmlBody, /účet|jana\.novotna/)
  })
})

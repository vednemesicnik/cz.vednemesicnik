import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { codeEmail } from './code-email.server.ts'

describe('the code e-mail', () => {
  it('carries the code and the ending, with nothing to answer and no address but the logo', () => {
    let message = codeEmail({
      code: 'K7M29XQP',
      codeId: 'cq8w2n5x7k3m9p4r6t1v0z2b',
      to: 'petr.maly@external.test',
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
})

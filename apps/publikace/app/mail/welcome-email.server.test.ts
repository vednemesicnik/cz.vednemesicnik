import * as assert from '@vednemesicnik/server-kit/assert.ts'
import { describe, it } from 'remix/test'

import { newKey } from '@vednemesicnik/server-kit/key.server.ts'
import { welcomeEmail } from './welcome-email.server.ts'

const FORM_KEY = newKey()

describe('the welcome e-mail', () => {
  it('escapes what the form gave and leaves out the co-author line for one author', () => {
    let message = welcomeEmail({
      articleName: 'Jídelna <b>po roce</b>',
      artworksUrl: 'https://publikace.vednemesicnik.test/l/p3Vd8nL1sQ6e/artworks',
      coauthors: [],
      documentUrl: 'https://docs.google.com/document/d/d-1/edit',
      formKey: FORM_KEY,
      issueName: 'VDM_2003_1',
      to: 'Tereza.Vlkova@external.test',
    })

    assert.equal(message.subject, 'Článek „Jídelna <b>po roce</b>“ je ve vydání VDM_2003_1')
    assert.ok(message.htmlBody.includes('Jídelna &lt;b&gt;po roce&lt;/b&gt;'))
    assert.ok(!message.htmlBody.includes('podílí'))
    assert.equal(message.idempotencyKey, `article-welcome:${FORM_KEY}:tereza.vlkova@external.test`)
  })
})

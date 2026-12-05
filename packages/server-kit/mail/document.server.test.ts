import * as assert from 'remix/assert'
import { describe, it } from 'remix/test'

import { EMAIL_LOGO_URL, escapeHtml, htmlDocument } from './document.server.ts'

describe('the e-mail document', () => {
  it('escapes what a person typed', () => {
    assert.equal(
      escapeHtml(`<a href="x">O'Neil & co</a>`),
      '&lt;a href=&quot;x&quot;&gt;O&#39;Neil &amp; co&lt;/a&gt;',
    )
  })

  it('puts the logo above the body and the escaped subject in the title', () => {
    let html = htmlDocument('Kód <b>', '<p>Tělo</p>')

    assert.ok(html.includes('<title>Kód &lt;b&gt;</title>'))
    assert.ok(html.includes(`<img src="${EMAIL_LOGO_URL}"`))
    assert.ok(html.indexOf('<img') < html.indexOf('<p>Tělo</p>'))
  })
})

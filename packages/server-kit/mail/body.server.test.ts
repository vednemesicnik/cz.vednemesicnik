import { describe, it } from 'remix/test'

import * as assert from '../assert.ts'
import { emailButton } from './body.server.ts'

describe('the button of an e-mail', () => {
  it('escapes its address and label, and sets its ground together with its text colour', () => {
    let html = emailButton('https://zadosti.vednemesicnik.test/?a=1&b="2"', 'Otevřít <žádost>')

    assert.match(html, /href="https:\/\/zadosti\.vednemesicnik\.test\/\?a=1&amp;b=&quot;2&quot;"/)
    assert.match(html, />Otevřít &lt;žádost&gt;<\/a>/)
    assert.match(html, /background:#7c3aed;color:#ffffff/)
  })

  it('outlines the other answer without a ground or a text colour of its own', () => {
    let html = emailButton('https://zadosti.vednemesicnik.test/', 'Odcházím', 'outline')

    assert.match(html, /border:1px solid #cad5e2;color:inherit/)
    assert.doesNotMatch(html, /background/)
  })
})

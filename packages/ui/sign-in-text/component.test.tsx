import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SignInText } from './component.tsx'

describe('SignInText', () => {
  it('draws a sentence of the card with its own style', async () => {
    let html = await renderToString(<SignInText>Kód byl odeslán.</SignInText>)
    assert.match(html, /<p data-sign-in-text="" class="rmxc-[^" ]+">Kód byl odeslán\.<\/p>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*line-height: 1\.55/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<SignInText id="sent">Odesláno</SignInText>)
    assert.match(html, /<p id="sent" data-sign-in-text=""/)
  })
})

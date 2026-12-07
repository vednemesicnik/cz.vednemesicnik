import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SoloCardText } from './component.tsx'

describe('SoloCardText', () => {
  it('draws a sentence of the card with its own style', async () => {
    let html = await renderToString(<SoloCardText>Kód byl odeslán.</SoloCardText>)
    assert.match(html, /<p data-solo-card-text="" class="rmxc-[^" ]+">Kód byl odeslán\.<\/p>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*line-height: 1\.55/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<SoloCardText id="sent">Odesláno</SoloCardText>)
    assert.match(html, /<p id="sent" data-solo-card-text=""/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogText } from './component.tsx'

describe('DialogText', () => {
  it('draws a paragraph of a dialog with its own style', async () => {
    let html = await renderToString(<DialogText>Vydání založená tímto účtem zůstanou.</DialogText>)
    assert.match(
      html,
      /<p data-dialog-text="" class="rmxc-[^" ]+">Vydání založená tímto účtem zůstanou\.<\/p>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*text-wrap: pretty/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<DialogText id="note">Poznámka</DialogText>)
    assert.match(html, /<p id="note" data-dialog-text=""/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PageLead } from './component.tsx'

describe('PageLead', () => {
  it('draws the sentence under the title at 16/1.5 within the text measure', async () => {
    let html = await renderToString(<PageLead>Přístup do Publikace a soubory.</PageLead>)
    assert.match(html, /<p class="rmxc-[^"]+">Přístup do Publikace a soubory.<\/p>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: var\(--font-size-md\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*line-height: var\(--line-height-md\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*max-width: var\(--detail-main-width\)/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

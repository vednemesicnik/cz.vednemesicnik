import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PreviewFrame } from './component.tsx'

describe('PreviewFrame', () => {
  it('draws the dashed line of a preview outside what it frames', async () => {
    let html = await renderToString(
      <PreviewFrame aria-label="Náhled">
        <p>Text</p>
      </PreviewFrame>,
    )
    assert.match(
      html,
      /<div aria-label="Náhled" data-preview-frame="" class="rmxc-[^"]+"><p>Text<\/p><\/div>/,
    )
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*outline: 2px dashed var\(--preview-outline\)/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

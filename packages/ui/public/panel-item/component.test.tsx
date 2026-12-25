import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PanelItem } from './component.tsx'

describe('PanelItem', () => {
  it('marks the section the page belongs to', async () => {
    let html = await renderToString(
      <PanelItem href="/" isActive>
        Vydání
      </PanelItem>,
    )
    assert.match(html, /<a aria-current="page" [^>]*>/)
  })

  it('draws the focus ring over the items beside it', async () => {
    let html = await renderToString(
      <PanelItem href="/" isActive={false}>
        Vydání
      </PanelItem>,
    )
    assert.match(html, /&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)[^}]*z-index: 1/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ImageTileFailText } from './component.tsx'

describe('ImageTileFailText', () => {
  it('draws the sentence as a paragraph of its own style', async () => {
    let html = await renderToString(<ImageTileFailText>Soubor se nenahrál.</ImageTileFailText>)
    assert.match(html, /<\/head><p class="rmxc-[^"]+">Soubor se nenahrál\.<\/p>$/)
  })
})

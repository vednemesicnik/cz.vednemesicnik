import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RadioTileGroup } from './component.tsx'

describe('RadioTileGroup', () => {
  it('lays its tiles on a grid of `--vdm-cols` columns, two unless set', async () => {
    let html = await renderToString(<RadioTileGroup id="kinds" />)
    assert.match(html, /<div id="kinds" data-radio-tile-group="" class="rmxc-[^" ]+"><\/div>$/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*grid-template-columns: repeat\(var\(--vdm-cols, 2\), minmax\(0, 1fr\)\)/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

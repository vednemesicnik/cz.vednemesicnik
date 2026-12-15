import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RadioRowGroup } from './component.tsx'

describe('RadioRowGroup', () => {
  it('lays its rows one under another', async () => {
    let html = await renderToString(<RadioRowGroup id="dates" />)
    assert.match(html, /<div id="dates" data-radio-row-group="" class="rmxc-[^" ]+"><\/div>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*grid-template-columns: minmax\(0, 1fr\)/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

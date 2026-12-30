import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Radio } from './component.tsx'

describe('Radio', () => {
  it('names a radio by the words beside it, with no frame around them', async () => {
    let html = await renderToString(
      <Radio checked name="rhythm" value="weekly">
        Týdně
      </Radio>,
    )
    assert.match(
      html,
      /<label data-radio="" data-rmx-key="weekly" class="rmxc-[^" ]+"><input checked name="rhythm" value="weekly" type="radio" class="rmxc-[^" ]+" \/>Týdně<\/label>$/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('shows its focus on the dial and greys a locked choice nobody chose', async () => {
    let html = await renderToString(<Radio name="rhythm" value="weekly" />)
    assert.match(html, /&:focus-visible[^}]*box-shadow: var\(--focus-shadow\)/)
    assert.match(html, /&:has\(\[aria-disabled="true"\]:not\(:checked\)\)/)
  })
})

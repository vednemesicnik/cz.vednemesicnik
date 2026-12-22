import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RadioRowDetail } from '../radio-row-detail/component.tsx'
import { RadioRowTag } from '../radio-row-tag/component.tsx'
import { RadioRow } from './component.tsx'

describe('RadioRow', () => {
  it('names a radio by all that stands on its row', async () => {
    let html = await renderToString(
      <RadioRow checked name="date" value="3">
        čtvrtek 3. prosince
        <RadioRowTag>Nejvíc Můžu</RadioRowTag>
        <RadioRowDetail>4 Můžu</RadioRowDetail>
      </RadioRow>,
    )
    assert.match(
      html,
      /<label data-radio-row="" data-rmx-key="3" class="rmxc-[^" ]+"><input checked name="date" value="3" type="radio" class="rmxc-[^" ]+" \/><span class="rmxc-[^" ]+">čtvrtek 3\. prosince<span data-radio-row-tag="" class="rmxc-[^" ]+">Nejvíc Můžu<\/span><span data-radio-row-detail="" class="rmxc-[^" ]+">4 Můžu<\/span><\/span><\/label>$/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('draws the chosen, focused and locked row from its input', async () => {
    let html = await renderToString(<RadioRow name="date" value="3" />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(:checked\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:has\(:focus-visible\)/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&:has\(\[aria-disabled="true"\]:not\(:checked\)\)/,
    )
  })
})

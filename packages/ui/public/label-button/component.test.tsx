import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { LabelButton } from './component.tsx'

describe('LabelButton', () => {
  it('draws the look of a button on a span', async () => {
    let html = await renderToString(
      <LabelButton emphasis="outline" size="sm">
        Vybrat soubory
      </LabelButton>,
    )
    assert.equal(html, '<span class="vdm-btn vdm-btn--outline vdm-btn--sm">Vybrat soubory</span>')
  })
})

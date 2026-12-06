import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { LabelButton } from './component.tsx'

describe('LabelButton', () => {
  it('draws the look of a button on a span', async () => {
    let html = await renderToString(
      <LabelButton size="sm" variant="outline">
        Vybrat soubory
      </LabelButton>,
    )
    assert.match(
      html,
      /<span data-size="sm" data-tone="neutral" data-variant="outline" class="rmxc-[^"]+">Vybrat soubory<\/span>/,
    )
  })
})

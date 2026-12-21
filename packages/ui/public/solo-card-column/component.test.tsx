import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SoloCardColumn } from './component.tsx'

describe('SoloCardColumn', () => {
  it('sets the note under the card in one column, no wider than the card', async () => {
    let html = await renderToString(
      <SoloCardColumn>
        <p>Nemáte účet na doméně spolku?</p>
      </SoloCardColumn>,
    )
    assert.match(html, /<div class="rmxc-[^"]+"><p>Nemáte účet na doméně spolku\?<\/p><\/div>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*max-width: 400px/)
  })
})

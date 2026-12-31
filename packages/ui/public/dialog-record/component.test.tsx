import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DialogRecord } from './component.tsx'

describe('DialogRecord', () => {
  it('draws the name over what tells the record apart', async () => {
    let html = await renderToString(
      <DialogRecord name="Městská knihovna Příklad">20260014 · 2 400,00 Kč</DialogRecord>,
    )

    assert.match(html, /<p[^>]* data-dialog-record=""/)
    assert.match(
      html,
      /<strong>Městská knihovna Příklad<\/strong><span>20260014 · 2 400,00 Kč<\/span>/,
    )
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { OrderRow } from './component.tsx'

describe('OrderRow', () => {
  it('leaves the slab of a change behind while it is dragged, and stays under the pointer', async () => {
    let html = await renderToString(
      <OrderRow id="role-3" isChanged>
        <span>Korektura</span>
      </OrderRow>,
    )
    let changed = html.indexOf('&[data-changed]::before {')
    let lifted = html.indexOf('&[data-lifted] {')
    assert.ok(changed > 0 && lifted > changed, 'the later rule wins, both being of one weight')
    assert.match(html.slice(lifted), /position: absolute;[^}]*&::before \{\s*content: none/)
  })
})

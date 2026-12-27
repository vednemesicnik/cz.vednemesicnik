import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Button } from '../button/component.tsx'
import { OrderRowMoves } from '../order-row-moves/component.tsx'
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

  it('keeps the neighbours of a moved row in sight when the page scrolls to it or its button', async () => {
    let html = await renderToString(
      <OrderRow id="role-3" isOrdered>
        <OrderRowMoves>
          <Button>Výš</Button>
        </OrderRowMoves>
      </OrderRow>,
    )
    assert.match(html, /&\[data-ordered\] \{[^}]*scroll-margin-block: 88px/)
    assert.match(html, /\[data-order-row-moves\] & \{\s*scroll-margin-block: 120px/)
  })
})

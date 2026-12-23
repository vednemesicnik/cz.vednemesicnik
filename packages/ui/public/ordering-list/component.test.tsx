import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { OrderRowLead } from '../order-row-lead/component.tsx'
import { OrderRowMoves } from '../order-row-moves/component.tsx'
import { OrderRowText } from '../order-row-text/component.tsx'
import { OrderRowTitle } from '../order-row-title/component.tsx'
import { OrderRow } from '../order-row/component.tsx'
import { movedText } from '../order-words.ts'
import { OrderingList } from './component.tsx'

async function render(moved: string | null): Promise<string> {
  let html = await renderToString(
    <OrderingList id="roles-order" label="Role redakce" moved={moved}>
      <OrderRow id="role-3" isOrdered>
        <OrderRowLead position={1} />
        <OrderRowText>
          <OrderRowTitle>Korektorka/korektor</OrderRowTitle>
        </OrderRowText>
        <OrderRowMoves>
          <button type="button">Výš</button>
        </OrderRowMoves>
      </OrderRow>
    </OrderingList>,
  )
  return html.replaceAll(/<!--.*?-->/g, '')
}

describe('OrderingList', () => {
  it('has rows that take focus, with a grip only a pointer meets and a name that leads nowhere', async () => {
    let html = await render(null)
    assert.match(html, /<ol [^>]*id="roles-order"/)
    assert.match(html, /<li [^>]*data-ordered=""[^>]*tabindex="-1"/)
    assert.doesNotMatch(html, /<li autofocus/)
    assert.match(html, /<span data-order-grip="" aria-hidden="true"/)
    assert.match(html, /<span data-order-position=""[^>]*>1<\/span>/)
    assert.doesNotMatch(html, /<a /)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('says a move in a region that is there before the first one', async () => {
    assert.match(await render(null), /<span role="status" class="vdm-sr-only"><\/span>/)
    assert.match(
      await render(movedText('Korektorka/korektor', 0, 9)),
      /role="status"[^>]*>Přesunuto: Korektorka\/korektor\. Pozice\s1, celkem\s9\.<\/span>/,
    )
  })
})

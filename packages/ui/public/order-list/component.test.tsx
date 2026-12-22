import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { OrderRowDetail } from '../order-row-detail/component.tsx'
import { OrderRowEnd } from '../order-row-end/component.tsx'
import { OrderRowFact } from '../order-row-fact/component.tsx'
import { OrderRowText } from '../order-row-text/component.tsx'
import { OrderRowTitle } from '../order-row-title/component.tsx'
import { OrderRow } from '../order-row/component.tsx'
import { OrderList } from './component.tsx'

describe('OrderList', () => {
  it('is a named list of rows keyed by their ids', async () => {
    let html = await renderToString(
      <OrderList label="Role redakce">
        <OrderRow id="role-3" isChanged isFocused>
          <OrderRowText>
            <OrderRowTitle href="/roles/3/edit">Korektorka/korektor</OrderRowTitle>
            <OrderRowDetail>Na webu: Korektura</OrderRowDetail>
          </OrderRowText>
          <OrderRowFact>
            <a href="/people">4 v redakci</a>
          </OrderRowFact>
          <OrderRowEnd>
            <button type="button">⋯</button>
          </OrderRowEnd>
        </OrderRow>
        <OrderRow id="role-4">
          <OrderRowText>
            <OrderRowTitle href="/roles/4/edit">Redaktor</OrderRowTitle>
          </OrderRowText>
        </OrderRow>
      </OrderList>,
    )
    assert.match(html, /<ol aria-label="Role redakce"/)
    assert.match(
      html,
      /<li autofocus data-changed="" data-rmx-key="role-3" id="role-3" tabindex="-1"/,
    )
    assert.match(html, /<li data-rmx-key="role-4" id="role-4"/)
    assert.match(html, /<span data-order-row-fact=""[^>]*><a href="\/people">4 v redakci/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('lets a name break after its slash and nowhere else', async () => {
    let html = await renderToString(
      <OrderRowTitle href="/roles/3/edit">Korektorka/korektor</OrderRowTitle>,
    )
    assert.match(html.replaceAll(/<!--.*?-->/g, ''), />Korektorka\/<wbr\s*\/?>korektor<\/a>/)
  })
})

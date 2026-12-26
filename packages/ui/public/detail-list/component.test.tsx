import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailList } from './component.tsx'

describe('DetailList', () => {
  it('draws bare terms and values, under each other in a list narrower than 480 px', async () => {
    let html = await renderToString(
      <DetailList id="facts">
        <dt>Příspěvek</dt>
        <dd>Rozhovor</dd>
      </DetailList>,
    )
    assert.match(
      html,
      /<dl id="facts" data-detail-list="" class="rmxc-[^"]+"><dt>Příspěvek<\/dt><dd>Rozhovor<\/dd><\/dl>/,
    )
    assert.match(html, /container-type: inline-size/)
    assert.match(html, /@container \(width < 480px\)[^<]*grid-column: 1 \/ -1/)
  })

  it('keeps short terms beside their values however narrow the list is', async () => {
    let html = await renderToString(
      <DetailList hasShortTerms>
        <dt>Číslo</dt>
        <dd>12</dd>
      </DetailList>,
    )
    assert.match(html, /<dl data-detail-list="" data-short-terms=""/)
  })
})

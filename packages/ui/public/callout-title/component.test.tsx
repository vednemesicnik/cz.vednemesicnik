import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CalloutTitle } from './component.tsx'

describe('CalloutTitle', () => {
  it('draws the heading line of a callout with its own style', async () => {
    let html = await renderToString(<CalloutTitle>Úloha neběží.</CalloutTitle>)
    assert.match(html, /<p data-callout-title="" class="rmxc-[^" ]+">Úloha neběží\.<\/p>$/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('stands 4 px above its sentence and ends on the padding as the last line', async () => {
    let html = await renderToString(<CalloutTitle>Nadpis</CalloutTitle>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*margin: 0 0 4px/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:last-child[^<]*margin-bottom: 0/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<CalloutTitle id="summary">Nadpis</CalloutTitle>)
    assert.match(html, /<p id="summary" data-callout-title=""/)
  })
})

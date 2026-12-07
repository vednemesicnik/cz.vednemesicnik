import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CalloutGroup } from './component.tsx'

describe('CalloutGroup', () => {
  it('draws the lead line of one place with its own style', async () => {
    let html = await renderToString(<CalloutGroup>Ve složce vydání:</CalloutGroup>)
    assert.match(html, /<p data-callout-group="" class="rmxc-[^" ]+">Ve složce vydání:<\/p>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-callout-list\] \+ &/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<CalloutGroup id="lead">Lead</CalloutGroup>)
    assert.match(html, /<p id="lead" data-callout-group=""/)
  })
})

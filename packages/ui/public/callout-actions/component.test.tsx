import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CalloutActions } from './component.tsx'

describe('CalloutActions', () => {
  it('draws the row of a callout’s buttons with its own style', async () => {
    let html = await renderToString(
      <CalloutActions>
        <a href="/settings/jobs">Zobrazit úlohy</a>
      </CalloutActions>,
    )
    assert.match(
      html,
      /<div data-callout-actions="" class="rmxc-[^" ]+"><a href="\/settings\/jobs">Zobrazit úlohy<\/a><\/div>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*flex-wrap: wrap/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('passes the attributes of a `<div>` through', async () => {
    let html = await renderToString(<CalloutActions data-return="/" />)
    assert.match(html, /<div data-return="\/" data-callout-actions=""/)
  })
})

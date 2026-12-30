import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PanelFootLink } from './component.tsx'

describe('PanelFootLink', () => {
  it('leads to the page and marks it only while it is on screen', async () => {
    let elsewhere = await renderToString(
      <PanelFootLink href="/me" isActive={false}>
        Můj profil
      </PanelFootLink>,
    )
    assert.match(elsewhere, /<a [^>]*href="\/me"[^>]*>Můj profil<\/a>/)
    assert.doesNotMatch(elsewhere, /<a [^>]*aria-current/)

    let onThePage = await renderToString(
      <PanelFootLink href="/me" isActive>
        Můj profil
      </PanelFootLink>,
    )
    assert.match(onThePage, /<a [^>]*aria-current="page"/)
  })

  it('takes a 44 px row in the menu', async () => {
    let html = await renderToString(<PanelFootLink href="/me" isActive={false} />)
    assert.match(html, /\[data-panel\]\[data-menu\] & \{[^}]*min-height: 44px/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ListHeaderAction } from '../list-header-action/component.tsx'
import { ListHeaderTitle } from '../list-header-title/component.tsx'
import { ListHeader } from './component.tsx'

describe('ListHeader', () => {
  it('draws the page’s heading and its action', async () => {
    let html = await renderToString(
      <ListHeader>
        <ListHeaderTitle>Vydání</ListHeaderTitle>
        <ListHeaderAction>Nové</ListHeaderAction>
      </ListHeader>,
    )
    assert.match(
      html,
      /<div data-list-header="" class="rmxc-[^"]+"><h1 class="rmxc-[^"]+">Vydání<\/h1><div class="rmxc-[^"]+">Nové<\/div><\/div>/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('lets the heading shrink inside the header, with the page title’s tokens', async () => {
    let html = await renderToString(
      <ListHeader>
        <ListHeaderTitle>Vydání</ListHeaderTitle>
      </ListHeader>,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-list-header\] > &/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: var\(--page-title-font-size\)/)
  })
})

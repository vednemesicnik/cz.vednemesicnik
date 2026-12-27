import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Tab } from '../tab/component.tsx'
import { Tabs } from './component.tsx'

describe('Tabs', () => {
  it('draws a named navigation of links, the page being read current', async () => {
    let html = await renderToString(
      <Tabs label="Nástěnka Spolek">
        <Tab href="/boards/spolek" isCurrent={false}>
          Nástěnka
        </Tab>
        <Tab href="/boards/spolek/archive" isCurrent>
          Archiv
        </Tab>
      </Tabs>,
    )
    assert.match(html, /<nav aria-label="Nástěnka Spolek" data-tabs="" /)
    assert.match(html, /<a href="\/boards\/spolek" class="[^"]+">Nástěnka<\/a>/)
    assert.match(
      html,
      /<a aria-current="page" href="\/boards\/spolek\/archive" class="[^"]+">Archiv<\/a>/,
    )
    assert.doesNotMatch(html, /role="tab|class="[^"]*vdm-/)
  })
})

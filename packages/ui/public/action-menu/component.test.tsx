import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { ActionMenu } from './component.tsx'

describe('ActionMenu', () => {
  it('draws a closed `⋯` named for its row, styled by the button and its own root', async () => {
    let html = await renderToString(
      <ActionMenu
        items={[{ href: 'https://docs.external.test/d/1', label: 'Otevřít v Google Docs' }]}
        label="Další akce VDM_2026_5"
      />,
    )
    assert.match(html, /<span data-action-menu="" class="rmxc-[^"]+">/)
    assert.match(
      html,
      /<button aria-controls="action-menu-[^"]+" aria-expanded="false" aria-label="Další akce VDM_2026_5" data-size="sm" data-tone="neutral" data-variant="outline" type="button" class="rmxc-[^"]+">⋯<\/button>/,
    )
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*\[data-action-menu\] > & \{[^}]*width: 30px/,
    )
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('draws nothing without an item', async () => {
    let html = await renderToString(<ActionMenu items={[]} label="Další akce" />)
    assert.doesNotMatch(html, /data-action-menu/)
  })
})

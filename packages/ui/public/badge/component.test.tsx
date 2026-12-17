import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Badge, type BadgeTone } from './component.tsx'

describe('Badge', () => {
  it('draws its label in its tone', async () => {
    let html = await renderToString(<Badge tone="violet">Správce</Badge>)
    assert.match(html, /<span data-tone="violet" class="rmxc-[^"]+">Správce<\/span>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('writes every tone as it is named', async () => {
    let tones: BadgeTone[] = ['amber', 'azure', 'emerald', 'rose', 'violet']
    for (let tone of tones) {
      let html = await renderToString(<Badge tone={tone}>Štítek</Badge>)
      assert.match(html, new RegExp(`data-tone="${tone}"`))
    }
  })

  it('draws its look with its own style, not the stylesheet', async () => {
    let html = await renderToString(<Badge tone="emerald">Štítek</Badge>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*line-height: 1\.3/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*border-radius: calc\(0\.5em \+ 6px\)/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&\[data-tone="emerald"\][^}]*var\(--badge-emerald-bg\)/,
    )
  })

  it('passes its own attributes through', async () => {
    let html = await renderToString(
      <Badge id="issue-badge" tone="emerald">
        Štítek
      </Badge>,
    )
    assert.match(html, /<span id="issue-badge" data-tone="emerald"/)
  })

  it('draws the outline as a hairline with no fill', async () => {
    let html = await renderToString(<Badge tone="outline">Sdílený</Badge>)
    assert.match(html, /<span data-tone="outline"/)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&\[data-tone="outline"\][^}]*var\(--badge-outline-border\)/,
    )
  })
})

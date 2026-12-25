import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { tied } from '../typography.ts'
import { PanelVersion } from './component.tsx'

describe('PanelVersion', () => {
  it('links a release to its notes in a new tab', async () => {
    let html = await renderToString(
      <PanelVersion version={{ kind: 'release', tag: 'zadosti-v1.0.0', version: '1.0.0' }} />,
    )
    let link = /<a [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(link, /class="rmxc-[^" ]+"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(
      link,
      /href="https:\/\/github\.com\/vednemesicnik\/cz\.vednemesicnik\/releases\/tag\/zadosti-v1\.0\.0"/,
    )
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener"/)
    assert.ok(html.includes(tied`Verze 1.0.0`), 'the number follows Verze on one line')
    assert.match(html, /<span class="vdm-sr-only">/)
  })

  it('links the commit alone to its own page', async () => {
    let html = await renderToString(
      <PanelVersion version={{ commit: '7a62267', kind: 'commit' }} />,
    )
    assert.match(
      html,
      /href="https:\/\/github\.com\/vednemesicnik\/cz\.vednemesicnik\/commit\/7a62267"/,
    )
    assert.match(html, /7a62267/)
  })

  it('says a development build as plain text', async () => {
    let html = await renderToString(<PanelVersion version={{ kind: 'development' }} />)
    assert.match(html, /<span class="rmxc-[^" ]+">Vývojové prostředí<\/span>$/)
  })

  it('stretches to a 44 px row in the menu and hovers as a link only', async () => {
    let html = await renderToString(<PanelVersion version={{ kind: 'development' }} />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel\]\[data-menu\] & \{/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:is\(a\):hover/)
  })

  it('stands 2 px under the manual, as the second row of its group', async () => {
    let html = await renderToString(<PanelVersion version={{ kind: 'development' }} />)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*\[data-panel-manual\] \+ & \{/)
    assert.match(html, /margin-top: -8px/)
  })

  it('draws nothing when production has no version', async () => {
    assert.equal(await renderToString(<PanelVersion version={null} />), '')
  })

  it('draws the focus ring over the row beside it', async () => {
    let html = await renderToString(
      <PanelVersion version={{ commit: '7a62267', kind: 'commit' }} />,
    )
    assert.match(html, /&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)[^}]*z-index: 1/)
  })
})

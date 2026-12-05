import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { tied } from '../public/typography.ts'
import { PanelVersion } from './component.tsx'

describe('PanelVersion', () => {
  it('links a release to its notes in a new tab', async () => {
    let html = await renderToString(
      <PanelVersion version={{ kind: 'release', tag: 'ucty-v1.0.0', version: '1.0.0' }} />,
    )
    let link = /<a [^>]*>/.exec(html)?.[0] ?? ''
    // The line's style adds a class of its own after the design system's.
    assert.match(link, /class="vdm-sidebar__version[ "]/)
    assert.match(
      link,
      /href="https:\/\/github\.com\/vednemesicnik\/cz\.vednemesicnik\/releases\/tag\/ucty-v1\.0\.0"/,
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
    assert.equal(html, '<span class="vdm-sidebar__version">Vývojové prostředí</span>')
  })

  it('draws nothing when production has no version', async () => {
    assert.equal(await renderToString(<PanelVersion version={null} />), '')
  })
})

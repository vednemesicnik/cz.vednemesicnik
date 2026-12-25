import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { Callout } from './component.tsx'

describe('Callout', () => {
  it('draws an info note without an icon', async () => {
    let html = await renderToString(<Callout tone="info">Poznámka</Callout>)
    assert.match(html, /<div data-callout="" data-tone="info" class="rmxc-[^"]+">Poznámka<\/div>/)
    assert.doesNotMatch(html, /<svg/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('lays a toned note out as its icon and its body', async () => {
    for (let tone of ['error', 'success', 'warning'] as const) {
      let html = await renderToString(<Callout tone={tone}>Text</Callout>)
      assert.match(
        html,
        new RegExp(
          `<div data-callout="" data-tone="${tone}" class="rmxc-[^"]+"><svg aria-hidden="true"[^>]*class="rmxc-[^"]+">.*</svg><div class="rmxc-[^"]+">Text</div></div>`,
        ),
      )
      assert.doesNotMatch(html, /class="[^"]*vdm-/)
    }
  })

  it('draws its look with its own style, the icon in the tone’s ink', async () => {
    let html = await renderToString(<Callout tone="error">Chyba</Callout>)
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*&\[data-tone="error"\][^<]*--vdm-callout-icon/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*&:not\(\[data-tone="info"\]\)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*color: var\(--vdm-callout-icon\)/)
  })

  it('draws the ring of the focused wrapper it is alone in', async () => {
    let html = await renderToString(<Callout tone="error">Chyba</Callout>)
    assert.match(
      html,
      /&:focus-visible, \[tabindex="-1"\]:focus-visible > &:only-child \{[^}]*box-shadow: var\(--focus-shadow\)/,
    )
  })
})

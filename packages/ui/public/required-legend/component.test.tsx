import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { RequiredLegend } from './component.tsx'

describe('RequiredLegend', () => {
  it('draws the design system’s legend with the asterisk', async () => {
    let html = await renderToString(<RequiredLegend />)
    assert.match(
      html,
      /<\/head><p class="rmxc-[^"]+">Pole označená <span aria-hidden="true" class="rmxc-[^"]+">\*<\/span><span class="vdm-sr-only">hvězdičkou<\/span> jsou povinná\.<\/p>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*color: var\(--text-secondary\)/)
  })

  it('reads as a whole sentence without the hidden asterisk', async () => {
    let html = await renderToString(<RequiredLegend />)
    let heard = html
      .replace(/^.*<\/head>/s, '')
      .replace(/<span aria-hidden="true"[^>]*>[^<]*<\/span>/g, '')
      .replace(/<[^>]+>/g, '')
    assert.equal(heard, 'Pole označená hvězdičkou jsou povinná.')
  })

  it('says it of one field when the form has no other', async () => {
    let html = await renderToString(<RequiredLegend isOneField />)
    assert.match(html, />Pole označené <span/)
    assert.match(html, /<\/span> je povinné\.<\/p>$/)
  })
})

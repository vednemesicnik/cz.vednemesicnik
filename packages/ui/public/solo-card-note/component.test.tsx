import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SoloCardNote } from './component.tsx'

describe('SoloCardNote', () => {
  it('draws a note of the card with its own style', async () => {
    let html = await renderToString(<SoloCardNote>Jen pro správce.</SoloCardNote>)
    assert.match(html, /<p data-solo-card-note="" class="rmxc-[^" ]+">Jen pro správce\.<\/p>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: 13px/)
    assert.doesNotMatch(html, /<p[^>]*data-quiet/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a quiet note for its colour', async () => {
    let html = await renderToString(<SoloCardNote isQuiet>Jen pro správce.</SoloCardNote>)
    assert.match(html, /<p data-quiet="" data-solo-card-note=""/)
    assert.match(html, /\[data-quiet\][^}]*color: var\(--text-tertiary\)/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<SoloCardNote id="who">Pro koho</SoloCardNote>)
    assert.match(html, /<p id="who" data-solo-card-note=""/)
  })
})

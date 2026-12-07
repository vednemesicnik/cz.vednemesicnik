import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SignInNote } from './component.tsx'

describe('SignInNote', () => {
  it('draws a note of the card with its own style', async () => {
    let html = await renderToString(<SignInNote>Jen pro správce.</SignInNote>)
    assert.match(html, /<p data-sign-in-note="" class="rmxc-[^" ]+">Jen pro správce\.<\/p>$/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*font-size: 13px/)
    assert.doesNotMatch(html, /<p[^>]*data-quiet/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })

  it('marks a quiet note for its colour', async () => {
    let html = await renderToString(<SignInNote isQuiet>Jen pro správce.</SignInNote>)
    assert.match(html, /<p data-quiet="" data-sign-in-note=""/)
    assert.match(html, /\[data-quiet\][^}]*color: var\(--text-tertiary\)/)
  })

  it('passes the attributes of a `<p>` through', async () => {
    let html = await renderToString(<SignInNote id="who">Pro koho</SignInNote>)
    assert.match(html, /<p id="who" data-sign-in-note=""/)
  })
})

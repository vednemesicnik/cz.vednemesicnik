import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SignInCard } from './component.tsx'

describe('SignInCard', () => {
  it('draws the card with its own styles and no class of the design system', async () => {
    let html = await renderToString(
      <SignInCard title="Přihlášení do Účtů">
        <p>Jen pro správce.</p>
      </SignInCard>,
    )
    assert.match(html, /<div data-sign-in-card="" class="rmxc-[^"]+">/)
    assert.match(html, /<h1 class="rmxc-[^"]+">Přihlášení do Účtů<\/h1>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*@media \(max-width: 767\.98px\)/)
  })

  it('draws the magazine’s name over a smaller title on the sign-in itself', async () => {
    let html = await renderToString(<SignInCard hasWordmark title="Přihlášení do Publikace" />)
    assert.match(html, /<div data-has-wordmark="" data-sign-in-card=""/)
    assert.match(html, /<span class="vdm-sr-only">Vedneměsíčník<\/span>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*--vdm-signin-title-size: 17px/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('names its gradient without a class prefix of the design system', async () => {
    let html = await renderToString(<SignInCard title="Jste odhlášeni" />)
    assert.match(html, /id="logo-gradient-[^"]+"/)
    assert.doesNotMatch(html, /vdm-logo/)
  })
})

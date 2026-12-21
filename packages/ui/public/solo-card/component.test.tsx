import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SoloCard } from './component.tsx'

describe('SoloCard', () => {
  it('draws the card with its own styles and no class of the design system', async () => {
    let html = await renderToString(
      <SoloCard title="Přihlášení do Žádostí">
        <p>Jen pro správce.</p>
      </SoloCard>,
    )
    assert.match(html, /<div data-solo-card="" class="rmxc-[^"]+">/)
    assert.match(html, /<h1 class="rmxc-[^"]+">Přihlášení do Žádostí<\/h1>/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*@media \(max-width: 767\.98px\)/)
  })

  it('draws the magazine’s name over a smaller title on the sign-in itself', async () => {
    let html = await renderToString(<SoloCard hasWordmark title="Přihlášení do Publikace" />)
    assert.match(html, /<div data-has-wordmark="" data-solo-card=""/)
    assert.match(html, /<span class="vdm-sr-only">Vedneměsíčník<\/span>/)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*--solo-card-title-size: 17px/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('draws the app’s name in a line of its own over the title', async () => {
    let html = await renderToString(<SoloCard appName="Portál" title="Stránka nenalezena" />)
    assert.match(
      html,
      /<p class="rmxc-[^"]+">Portál<\/p><h1 class="rmxc-[^"]+">Stránka nenalezena</,
    )
    assert.doesNotMatch(html, /<div data-has-wordmark|Vedneměsíčník/)
  })

  it('names its gradient without a class prefix of the design system', async () => {
    let html = await renderToString(<SoloCard title="Jste odhlášeni" />)
    assert.match(html, /id="logo-gradient-[^"]+"/)
    assert.doesNotMatch(html, /vdm-logo/)
  })
})

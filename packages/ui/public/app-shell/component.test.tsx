import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { AppShell } from './component.tsx'

describe('AppShell', () => {
  it('draws the phone’s top bar with its own styles and no class of the design system', async () => {
    let html = await renderToString(
      <AppShell panel={(isMenu) => <aside>{isMenu ? 'menu' : 'panel'}</aside>} title="Vydání">
        <main>Stránka</main>
      </AppShell>,
    )
    assert.match(html, /<header data-top-bar="" class="rmxc-[^"]+"><svg /)
    assert.match(html, /<span class="rmxc-[^"]+">Vydání<\/span>/)
    assert.match(html, /aria-haspopup="dialog"/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
    /* _Menu_ takes its place at the end of the bar from the button's own style. */
    assert.match(
      html,
      /<style data-rmx-style[^>]*>[^<]*\[data-top-bar\] > & \{\s*margin-left: auto/,
    )
  })
})

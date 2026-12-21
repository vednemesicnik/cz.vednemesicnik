import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CardPage } from './component.tsx'

describe('CardPage', () => {
  it('stands its card in a page the height of the window', async () => {
    let html = await renderToString(
      <CardPage>
        <section>Karta</section>
      </CardPage>,
    )
    assert.match(
      html,
      /<div data-card-page="" class="rmxc-[^" ]+"><section>Karta<\/section><\/div>/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*min-height: 100dvh/)
    assert.match(html, /@media \(max-width: 767\.98px\)/)
    assert.doesNotMatch(html, /class="[^"]*vdm-/)
  })
})

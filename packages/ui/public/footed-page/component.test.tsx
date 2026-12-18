import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { FootedPage } from './component.tsx'

describe('FootedPage', () => {
  it('ends a page the height of the window with the foot to the reader’s chapter', async () => {
    let html = await renderToString(
      <FootedPage manualHref="/manual#zadatele">
        <main>Formulář</main>
      </FootedPage>,
    )
    assert.match(
      html,
      /<\/head><div class="rmxc-[^" ]+"><main>Formulář<\/main><footer data-page-foot="" [^>]*>.*href="\/manual#zadatele".*<\/footer><\/div>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*min-height: 100dvh/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { CardPage } from './component.tsx'

describe('CardPage', () => {
  it('stands its card in a page the height of the window, the foot last', async () => {
    let html = await renderToString(
      <CardPage>
        <section>Karta</section>
      </CardPage>,
    )
    assert.match(
      html,
      /<div class="rmxc-[^" ]+"><div class="rmxc-[^" ]+"><section>Karta<\/section><\/div><footer data-page-foot="" [^>]*>.*<\/footer><\/div>$/,
    )
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*min-height: 100dvh/)
    assert.match(html, /@media \(max-width: 767\.98px\)/)
    assert.doesNotMatch(html, /class="[^"]*vdm-(?!sr-only)/)
  })

  it('links the foot to the manual, or to the reader’s chapter', async () => {
    let whole = await renderToString(<CardPage />)
    assert.match(whole, /<footer [^>]*>.*href="\/manual"/)
    let chapter = await renderToString(<CardPage manualHref="/manual#zadatele" />)
    assert.match(chapter, /<footer [^>]*>.*href="\/manual#zadatele"/)
  })
})

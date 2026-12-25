import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DetailSectionTitle } from './component.tsx'

describe('DetailSectionTitle', () => {
  it('takes focus where the page asks for it', async () => {
    let html = await renderToString(
      <DetailSectionTitle id="people" isFocused>
        Lidé
      </DetailSectionTitle>,
    )
    assert.match(html, /<h2 (?=[^>]*autofocus)(?=[^>]*tabindex="-1")(?=[^>]*id="people")/)
  })

  it('is as wide as its text, so the focus ring goes round the words', async () => {
    let html = await renderToString(<DetailSectionTitle id="people">Lidé</DetailSectionTitle>)
    assert.match(html, /<style data-rmx-style[^>]*>[^<]*width: fit-content/)
    assert.match(html, /&:focus-visible \{[^}]*box-shadow: var\(--focus-shadow\)/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PaperPhoto } from './component.tsx'

describe('PaperPhoto', () => {
  it('shows the photo as a link to itself in a new tab', async () => {
    let html = await renderToString(
      <PaperPhoto
        alt="Fotka listu"
        failText="Náhled se nepodařilo načíst."
        href="/papers/1"
        label="Otevřít fotku"
      />,
    )
    assert.match(html, /<a (?=[^>]*aria-label="Otevřít fotku")(?=[^>]*href="\/papers\/1")/)
    assert.match(html, /<a (?=[^>]*rel="noopener")(?=[^>]*target="_blank")/)
    assert.match(html, /<img (?=[^>]*alt="Fotka listu")(?=[^>]*src="\/papers\/1")/)
    assert.doesNotMatch(html, /data-callout=/)
  })
})

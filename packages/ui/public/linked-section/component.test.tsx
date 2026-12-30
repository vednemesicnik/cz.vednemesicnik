import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { LinkedSection } from './component.tsx'

describe('LinkedSection', () => {
  it('is named by its heading and leads to its page', async () => {
    let html = await renderToString(
      <LinkedSection href="/settings/email" linkLabel="Upravit texty" title="E‑maily">
        Výchozí texty.
      </LinkedSection>,
    )
    let id = /<section[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1]
    assert.match(html, new RegExp(`<h2[^>]*id="${id}"[^>]*>E‑maily</h2>`))
    assert.match(html, /<a[^>]*href="\/settings\/email"[^>]*>Upravit texty<\/a>/)
    assert.match(html, /<p[^>]*>Výchozí texty\.<\/p>/)
  })
})

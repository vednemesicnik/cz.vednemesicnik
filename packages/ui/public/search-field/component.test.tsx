import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { SearchField } from './component.tsx'

describe('SearchField', () => {
  it('is a search input with its label for a screen reader and the query it was sent with', async () => {
    let html = await renderToString(<SearchField label="Hledat" name="q" query="nov" />)
    assert.match(html, /<span class="vdm-sr-only"><label[^>]*>Hledat<\/label><\/span>/)
    let input = /<input [^>]*>/.exec(html)?.[0] ?? ''
    assert.match(input, /name="q"/)
    assert.match(input, /type="search"/)
    assert.match(input, /value="nov"/)
    assert.doesNotMatch(html, /role="status"/)
  })

  it('says nothing about the result when the page opens', async () => {
    let html = await renderToString(
      <SearchField label="Hledat" name="q" query="nov" resultText="Nalezeno: 2" />,
    )
    assert.match(html, /<span [^>]*role="status"[^>]*><\/span>/)
  })
})

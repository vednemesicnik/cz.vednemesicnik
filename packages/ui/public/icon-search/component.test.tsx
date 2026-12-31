import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { IconSearch } from './component.tsx'

describe('IconSearch', () => {
  it('draws Lucide’s `search` as decoration, 16 px unless told otherwise', async () => {
    let html = await renderToString(<IconSearch />)
    assert.match(
      html,
      /^<svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="16">.+<\/svg>$/,
    )
  })

  it('takes its size', async () => {
    let html = await renderToString(<IconSearch size={12} />)
    assert.match(html, /<svg [^>]*height="12"[^>]*width="12">/)
  })
})

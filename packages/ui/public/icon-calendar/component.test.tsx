import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { IconCalendar } from './component.tsx'

describe('IconCalendar', () => {
  it('draws Lucide’s `calendar` as decoration, 16 px unless told otherwise', async () => {
    let html = await renderToString(<IconCalendar />)
    assert.match(
      html,
      /^<svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="16">.+<\/svg>$/,
    )
  })

  it('takes its size', async () => {
    let html = await renderToString(<IconCalendar size={12} />)
    assert.match(html, /<svg [^>]*height="12"[^>]*width="12">/)
  })
})

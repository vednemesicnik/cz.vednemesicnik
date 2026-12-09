import * as assert from 'remix/assert'
import { css } from 'remix/component'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { IconTriangleAlert } from './component.tsx'

describe('IconTriangleAlert', () => {
  it('draws Lucide’s `triangle-alert` as decoration, 16 px unless told otherwise', async () => {
    let html = await renderToString(<IconTriangleAlert />)
    assert.match(
      html,
      /^<svg aria-hidden="true" fill="none" focusable="false" height="16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" viewBox="0 0 24 24" width="16">.+<\/svg>$/,
    )
  })

  it('takes its size, the caller’s attributes and its mix', async () => {
    let html = await renderToString(
      <IconTriangleAlert data-off="" mix={css({ height: '1lh' })} size={22} />,
    )
    assert.match(html, /<svg [^>]*height="22"[^>]*width="22" data-off="" class="rmxc-[^"]+">/)
  })
})

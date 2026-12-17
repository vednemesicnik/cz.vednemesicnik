import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { OrderButton } from './component.tsx'

describe('OrderButton', () => {
  it('names its arrow for a screen reader and submits its value', async () => {
    let html = await renderToString(
      <OrderButton direction="up" label="Výš: Publikace" name="direction" value="up" />,
    )
    assert.match(html, /data-order-button=""/)
    assert.match(html, /aria-label="Výš: Publikace"/)
    assert.match(html, /type="submit"/)
    assert.match(html, /value="up"/)
    assert.doesNotMatch(html, /<button [^>]*aria-disabled/)
  })

  it('stays focusable at the end of the list, only marked as doing nothing', async () => {
    let html = await renderToString(<OrderButton direction="down" isAtEnd label="Níž: Publikace" />)
    assert.match(html, /<button [^>]*aria-disabled="true"/)
    assert.doesNotMatch(html, /<button [^>]*\sdisabled[=\s>]/)
  })
})

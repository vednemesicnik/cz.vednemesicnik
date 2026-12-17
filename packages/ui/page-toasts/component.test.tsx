import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { PageToasts } from './component.tsx'

describe('PageToasts', () => {
  it('keeps both live regions in the page with no toast', async () => {
    let html = await renderToString(<PageToasts tallest={83} />)
    assert.match(html, /data-toast-slot/)
    assert.match(html, /role="alert"/)
    assert.match(html, /role="status"/)
    assert.doesNotMatch(html, /data-toast=/)
  })

  it('draws an error with its close button and its detail', async () => {
    let html = await renderToString(
      <PageToasts
        tallest={83}
        toast={{ detail: 'Pozvánka odešla 3 lidem.', message: 'Neuloženo.', tone: 'error' }}
      />,
    )
    assert.match(html, /data-tone="error"/)
    assert.match(html, /Neuloženo\./)
    assert.match(html, /Pozvánka odešla 3 lidem\./)
    assert.match(html, /<button [^>]*data-toast-close=""/)
    assert.doesNotMatch(html, /<div data-leaving=""/)
  })

  it('lets a neutral toast leave by itself, without a close button', async () => {
    let html = await renderToString(
      <PageToasts tallest={83} toast={{ message: 'Uloženo.', tone: 'neutral' }} />,
    )
    assert.match(html, /data-tone="neutral"/)
    assert.match(html, /<div data-leaving=""/)
    assert.doesNotMatch(html, /<button [^>]*data-toast-close=""/)
  })
})

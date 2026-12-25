import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DropZoneDrop } from './component.tsx'

describe('DropZoneDrop', () => {
  it('goes where there is no mouse', async () => {
    let html = await renderToString(<DropZoneDrop>nebo sem soubor přetáhněte</DropZoneDrop>)
    assert.match(html, /data-drop-zone-drop=""[^>]*>nebo sem soubor přetáhněte</)
    assert.match(html, /@media \(hover: none\), \(pointer: coarse\)/)
  })
})

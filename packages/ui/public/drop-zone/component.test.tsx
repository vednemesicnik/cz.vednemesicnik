import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { DropZone } from './component.tsx'

describe('DropZone', () => {
  it('is a label around the caller’s file input, with no flag by default', async () => {
    let html = await renderToString(
      <DropZone>
        <input type="file" />
      </DropZone>,
    )
    assert.match(html, /<\/head><label class="rmxc-[^"]+"><input type="file" ?\/?><\/label>$/)
  })

  it('marks an error, files dragged over it and content that wraps', async () => {
    let html = await renderToString(<DropZone isInvalid isOver isWrapping />)
    assert.match(html, /data-invalid=""/)
    assert.match(html, /data-wrapping=""/)
    assert.match(html, /data-over=""/)
    assert.doesNotMatch(html.split('</head>')[1] ?? '', /class="vdm-/)
  })
})

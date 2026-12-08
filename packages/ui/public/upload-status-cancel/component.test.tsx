import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { UploadStatusCancel } from './component.tsx'

describe('UploadStatusCancel', () => {
  it('is a button that submits nothing, with the caller’s attributes', async () => {
    let html = await renderToString(
      <UploadStatusCancel aria-label="Zrušit nahrávání obraz.png" data-cancel="3">
        Zrušit
      </UploadStatusCancel>,
    )
    assert.match(html, /<\/head><button [^>]*type="button"[^>]*>Zrušit<\/button>$/)
    assert.match(html, /aria-label="Zrušit nahrávání obraz.png"/)
    assert.match(html, /data-cancel="3"/)
    assert.doesNotMatch(html.split('</head>')[1] ?? '', /class="vdm-/)
  })
})

import * as assert from 'remix/assert'
import { renderToString } from 'remix/component/server'
import { describe, it } from 'remix/test'

import { UploadStatusCancel } from '../upload-status-cancel/component.tsx'
import { UploadStatus } from './component.tsx'

describe('UploadStatus', () => {
  it('names the progress bar by its label and hides the row’s copy from screen readers', async () => {
    let html = await renderToString(
      <UploadStatus label="Nahrává se">
        <UploadStatusCancel aria-label="Zrušit nahrávání obraz.png">Zrušit</UploadStatusCancel>
      </UploadStatus>,
    )
    assert.match(html, /<\/head><div data-upload-status="" class="rmxc-[^"]+">/)
    assert.match(html, /<span aria-hidden="true" class="rmxc-[^"]+">Nahrává se<\/span><button /)
    assert.match(html, /<div aria-label="Nahrává se" role="progressbar" class="rmxc-[^"]+"><div /)
    assert.doesNotMatch(html.split('</head>')[1] ?? '', /class="vdm-/)
  })
})
